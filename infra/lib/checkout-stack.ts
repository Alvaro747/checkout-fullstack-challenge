import * as path from 'node:path';
import * as fs from 'node:fs';
import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  StackProps,
} from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { DockerImageAsset, Platform } from 'aws-cdk-lib/aws-ecr-assets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import { apiUserData } from './api-user-data';

export interface CheckoutStackProps extends StackProps {
  /**
   * Origen HTTPS de la pasarela de pagos (p. ej. https://sandbox.example.com). El navegador
   * tokeniza la tarjeta contra ese origen, así que la CSP debe permitirlo. Llega por variable
   * de entorno al desplegar: no se versiona.
   */
  paymentGatewayOrigin: string;
  /** Carpeta con el build de la SPA. Si no existe, se publica una página provisional. */
  siteDirectory: string;
  /** Documentación del repo (docs/): se publica en /docs/ (arquitectura, diagramas y capturas). */
  docsDirectory?: string;
  baseFeeInCents?: number;
  deliveryFeeInCents?: number;
}

/**
 * Infraestructura completa del checkout (ver docs/arquitectura.html, sección Infraestructura):
 * CloudFront delante de S3 (SPA) y de una EC2 con la API en Docker; RDS PostgreSQL en subred privada.
 * Sin NAT Gateway: la EC2 sale a internet por su IP pública y la base no es accesible desde fuera.
 */
export class CheckoutStack extends Stack {
  constructor(scope: Construct, id: string, props: CheckoutStackProps) {
    super(scope, id, props);

    // ---------- Red ----------
    const vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: 'database', subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    // ---------- Base de datos ----------
    const database = new rds.DatabaseInstance(this, 'Database', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16,
      }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      databaseName: 'checkout',
      credentials: rds.Credentials.fromGeneratedSecret('checkout'),
      allocatedStorage: 20,
      storageType: rds.StorageType.GP3,
      storageEncrypted: true,
      multiAz: false,
      publiclyAccessible: false,
      backupRetention: Duration.days(1),
      deleteAutomatedBackups: true,
      // Entorno de prueba: `cdk destroy` debe poder borrarlo todo.
      deletionProtection: false,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // ---------- Secretos de la pasarela ----------
    // Se crea con un valor aleatorio; el valor real (JSON con URL y llaves) se carga con el CLI.
    const paymentSecret = new secretsmanager.Secret(this, 'PaymentGatewaySecret', {
      secretName: 'checkout/payment-gateway',
      description:
        'URL y llaves de la pasarela de pagos: {"PAYMENT_API_URL","PAYMENT_PUBLIC_KEY","PAYMENT_PRIVATE_KEY","PAYMENT_INTEGRITY_KEY"}',
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // ---------- API ----------
    const image = new DockerImageAsset(this, 'ApiImage', {
      directory: path.join(__dirname, '../../backend'),
      platform: Platform.LINUX_ARM64,
    });

    const logGroup = new logs.LogGroup(this, 'ApiLogs', {
      logGroupName: '/checkout/api',
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const role = new iam.Role(this, 'ApiRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      // Acceso de emergencia por Systems Manager (sin SSH ni llaves).
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore'),
      ],
    });
    database.secret!.grantRead(role);
    paymentSecret.grantRead(role);
    image.repository.grantPull(role);
    logGroup.grantWrite(role);

    // El puerto 80 solo acepta tráfico desde CloudFront (lista administrada por AWS).
    const cloudFrontOrigins = ec2.PrefixList.fromLookup(this, 'CloudFrontOrigins', {
      prefixListName: 'com.amazonaws.global.cloudfront.origin-facing',
    });
    const apiSecurityGroup = new ec2.SecurityGroup(this, 'ApiSecurityGroup', {
      vpc,
      description: 'API: solo HTTP desde CloudFront',
      allowAllOutbound: true,
    });
    apiSecurityGroup.addIngressRule(
      ec2.Peer.prefixList(cloudFrontOrigins.prefixListId),
      ec2.Port.tcp(80),
      'HTTP desde CloudFront',
    );

    const userData = ec2.UserData.forLinux();
    userData.addCommands(
      ...apiUserData({
        region: this.region,
        imageUri: image.imageUri,
        databaseSecretArn: database.secret!.secretArn,
        paymentSecretArn: paymentSecret.secretArn,
        logGroupName: logGroup.logGroupName,
        baseFeeInCents: props.baseFeeInCents ?? 300_000,
        deliveryFeeInCents: props.deliveryFeeInCents ?? 1_000_000,
      }),
    );

    const instance = new ec2.Instance(this, 'ApiInstance', {
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      associatePublicIpAddress: true,
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      machineImage: ec2.MachineImage.latestAmazonLinux2023({
        cpuType: ec2.AmazonLinuxCpuType.ARM_64,
      }),
      securityGroup: apiSecurityGroup,
      role,
      userData,
      // Una imagen nueva cambia el script de arranque: se reemplaza la instancia en cada deploy de la API.
      userDataCausesReplacement: true,
      requireImdsv2: true,
      blockDevices: [
        {
          deviceName: '/dev/xvda',
          volume: ec2.BlockDeviceVolume.ebs(16, {
            volumeType: ec2.EbsDeviceVolumeType.GP3,
            encrypted: true,
          }),
        },
      ],
    });
    database.connections.allowDefaultPortFrom(instance, 'API hacia PostgreSQL');

    // ---------- Frontend ----------
    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // SPA: cualquier ruta sin extensión (/products/123) devuelve index.html.
    // Se hace con una función y no con páginas de error, para no tapar los 404 JSON de la API.
    const spaRouting = new cloudfront.Function(this, 'SpaRouting', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        "function handler(event) { var r = event.request; if (!r.uri.includes('.')) { r.uri = '/index.html'; } return r; }",
      ),
    });

    const siteHeaders = new cloudfront.ResponseHeadersPolicy(this, 'SiteHeaders', {
      securityHeadersBehavior: {
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        contentSecurityPolicy: {
          contentSecurityPolicy: [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data:",
            `connect-src 'self' ${props.paymentGatewayOrigin}`,
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
            'upgrade-insecure-requests',
          ].join('; '),
          override: true,
        },
      },
    });

    // La API ya envía sus cabeceras con helmet (incluida una CSP compatible con Swagger);
    // aquí solo se fuerzan HSTS y nosniff.
    const apiHeaders = new cloudfront.ResponseHeadersPolicy(this, 'ApiHeaders', {
      securityHeadersBehavior: {
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
      },
    });

    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: 'Checkout: SPA + API',
      defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: siteHeaders,
        functionAssociations: [
          { function: spaRouting, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      additionalBehaviors: {
        'api/*': {
          origin: new origins.HttpOrigin(instance.instancePublicDnsName, {
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
            httpPort: 80,
            readTimeout: Duration.seconds(30),
          }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          responseHeadersPolicy: apiHeaders,
        },
      },
    });

    // Dos subidas con caché distinto: los archivos con hash de Vite (/assets) no cambian nunca,
    // y el resto (index.html, imágenes, favicon) se revalida en cada visita para que un despliegue
    // nuevo se vea de inmediato y nadie quede con un index.html que apunte a assets viejos.
    const site = s3deploy.Source.asset(siteSource(props.siteDirectory));
    const hashedAssets = new s3deploy.BucketDeployment(this, 'SiteAssets', {
      sources: [site],
      destinationBucket: siteBucket,
      include: ['assets/*'],
      exclude: ['*'],
      prune: false,
      cacheControl: [
        s3deploy.CacheControl.setPublic(),
        s3deploy.CacheControl.maxAge(Duration.days(365)),
        s3deploy.CacheControl.immutable(),
      ],
    });
    const pages = new s3deploy.BucketDeployment(this, 'SiteDeployment', {
      sources: [site],
      destinationBucket: siteBucket,
      exclude: ['assets/*'],
      prune: false,
      cacheControl: [s3deploy.CacheControl.noCache()],
      distribution,
      distributionPaths: ['/*'],
    });
    // El index.html nuevo se publica después de sus assets.
    pages.node.addDependency(hashedAssets);

    // La documentación de arquitectura, en el mismo dominio: /docs/arquitectura.html.
    if (props.docsDirectory) {
      const docs = new s3deploy.BucketDeployment(this, 'DocsDeployment', {
        sources: [
          s3deploy.Source.asset(props.docsDirectory, { exclude: ['**/*.py'] }),
        ],
        destinationBucket: siteBucket,
        destinationKeyPrefix: 'docs/',
        prune: false,
        cacheControl: [s3deploy.CacheControl.noCache()],
        distribution,
        distributionPaths: ['/docs/*'],
      });
      docs.node.addDependency(pages);
    }

    // ---------- Salidas ----------
    new CfnOutput(this, 'SiteUrl', { value: `https://${distribution.distributionDomainName}` });
    new CfnOutput(this, 'ArchitectureUrl', {
      value: `https://${distribution.distributionDomainName}/docs/arquitectura.html`,
    });
    new CfnOutput(this, 'ApiDocsUrl', {
      value: `https://${distribution.distributionDomainName}/api/docs`,
    });
    new CfnOutput(this, 'PaymentSecretName', { value: paymentSecret.secretName });
    new CfnOutput(this, 'ApiInstanceId', { value: instance.instanceId });
    new CfnOutput(this, 'ApiLogGroup', { value: logGroup.logGroupName });
  }
}

/** El build de la SPA si existe; si no, una página provisional (el frontend aún no está listo). */
const siteSource = (siteDirectory: string): string =>
  fs.existsSync(path.join(siteDirectory, 'index.html'))
    ? siteDirectory
    : path.join(__dirname, '../placeholder');
