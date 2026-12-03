import * as fs from "node:fs";
import * as path from "node:path";
import { Duration, RemovalPolicy } from "aws-cdk-lib";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import type * as ec2 from "aws-cdk-lib/aws-ec2";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import type { Construct } from "constructs";
import { createSecurityHeaders } from "./security-headers";

interface SiteProps {
  apiInstance: ec2.Instance;
  paymentGatewayOrigin: string;
  siteDirectory: string;
  docsDirectory?: string;
}

/**
 * CloudFront como única entrada: la SPA desde un bucket S3 privado (OAC) y /api/* hacia la EC2.
 * Publica la SPA (assets con hash inmutables, páginas revalidadas) y la documentación en /docs/.
 */
export function createSite(
  scope: Construct,
  {
    apiInstance,
    paymentGatewayOrigin,
    siteDirectory,
    docsDirectory,
  }: SiteProps,
): cloudfront.Distribution {
  const siteBucket = new s3.Bucket(scope, "SiteBucket", {
    blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
    encryption: s3.BucketEncryption.S3_MANAGED,
    enforceSSL: true,
    removalPolicy: RemovalPolicy.DESTROY,
    autoDeleteObjects: true,
  });

  // SPA: cualquier ruta sin extensión (/products/123) devuelve index.html.
  // Se hace con una función y no con páginas de error, para no tapar los 404 JSON de la API.
  const spaRouting = new cloudfront.Function(scope, "SpaRouting", {
    runtime: cloudfront.FunctionRuntime.JS_2_0,
    code: cloudfront.FunctionCode.fromInline(
      "function handler(event) { var r = event.request; if (!r.uri.includes('.')) { r.uri = '/index.html'; } return r; }",
    ),
  });

  const { siteHeaders, apiHeaders } = createSecurityHeaders(
    scope,
    paymentGatewayOrigin,
  );

  const distribution = new cloudfront.Distribution(scope, "Distribution", {
    comment: "Checkout: SPA + API",
    defaultRootObject: "index.html",
    priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
    httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
    defaultBehavior: {
      origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      responseHeadersPolicy: siteHeaders,
      functionAssociations: [
        {
          function: spaRouting,
          eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
        },
      ],
    },
    additionalBehaviors: {
      "api/*": {
        origin: new origins.HttpOrigin(apiInstance.instancePublicDnsName, {
          protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
          httpPort: 80,
          readTimeout: Duration.seconds(30),
        }),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        originRequestPolicy:
          cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        responseHeadersPolicy: apiHeaders,
      },
    },
  });

  // Dos subidas con caché distinto: los archivos con hash de Vite (/assets) no cambian nunca,
  // y el resto (index.html, imágenes, favicon) se revalida en cada visita para que un despliegue
  // nuevo se vea de inmediato y nadie quede con un index.html que apunte a assets viejos.
  const site = s3deploy.Source.asset(siteSource(siteDirectory));
  const hashedAssets = new s3deploy.BucketDeployment(scope, "SiteAssets", {
    sources: [site],
    destinationBucket: siteBucket,
    include: ["assets/*"],
    exclude: ["*"],
    prune: false,
    cacheControl: [
      s3deploy.CacheControl.setPublic(),
      s3deploy.CacheControl.maxAge(Duration.days(365)),
      s3deploy.CacheControl.immutable(),
    ],
  });
  const pages = new s3deploy.BucketDeployment(scope, "SiteDeployment", {
    sources: [site],
    destinationBucket: siteBucket,
    exclude: ["assets/*"],
    prune: false,
    cacheControl: [s3deploy.CacheControl.noCache()],
    distribution,
    distributionPaths: ["/*"],
  });
  // El index.html nuevo se publica después de sus assets.
  pages.node.addDependency(hashedAssets);

  // La documentación de arquitectura, en el mismo dominio: /docs/arquitectura.html.
  if (docsDirectory) {
    const docs = new s3deploy.BucketDeployment(scope, "DocsDeployment", {
      sources: [s3deploy.Source.asset(docsDirectory, { exclude: ["**/*.py"] })],
      destinationBucket: siteBucket,
      destinationKeyPrefix: "docs/",
      prune: false,
      cacheControl: [s3deploy.CacheControl.noCache()],
      distribution,
      distributionPaths: ["/docs/*"],
    });
    docs.node.addDependency(pages);
  }
  return distribution;
}

/** El build de la SPA si existe; si no, una página provisional. */
const siteSource = (siteDirectory: string): string =>
  fs.existsSync(path.join(siteDirectory, "index.html"))
    ? siteDirectory
    : path.join(__dirname, "../placeholder");
