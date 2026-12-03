import * as path from "node:path";
import { RemovalPolicy, Stack } from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import { DockerImageAsset, Platform } from "aws-cdk-lib/aws-ecr-assets";
import * as iam from "aws-cdk-lib/aws-iam";
import * as logs from "aws-cdk-lib/aws-logs";
import type * as rds from "aws-cdk-lib/aws-rds";
import type * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import type { Construct } from "constructs";
import { apiUserData } from "./api-user-data";

interface ApiProps {
  vpc: ec2.IVpc;
  database: rds.DatabaseInstance;
  paymentSecret: secretsmanager.ISecret;
  fees: { baseFeeInCents: number; deliveryFeeInCents: number };
}

/**
 * La API en Docker sobre una EC2 t4g.micro (ARM): imagen en ECR, logs en CloudWatch, rol con
 * permisos mínimos y el puerto 80 abierto solo a CloudFront. Sin SSH: acceso por Systems Manager.
 */
export function createApi(
  scope: Construct,
  { vpc, database, paymentSecret, fees }: ApiProps,
) {
  const image = new DockerImageAsset(scope, "ApiImage", {
    directory: path.join(__dirname, "../../backend"),
    platform: Platform.LINUX_ARM64,
  });

  const logGroup = new logs.LogGroup(scope, "ApiLogs", {
    logGroupName: "/checkout/api",
    retention: logs.RetentionDays.ONE_WEEK,
    removalPolicy: RemovalPolicy.DESTROY,
  });

  const role = new iam.Role(scope, "ApiRole", {
    assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
    // Acceso de emergencia por Systems Manager (sin SSH ni llaves).
    managedPolicies: [
      iam.ManagedPolicy.fromAwsManagedPolicyName(
        "AmazonSSMManagedInstanceCore",
      ),
    ],
  });
  database.secret!.grantRead(role);
  paymentSecret.grantRead(role);
  image.repository.grantPull(role);
  logGroup.grantWrite(role);

  // El puerto 80 solo acepta tráfico desde CloudFront (lista administrada por AWS).
  const cloudFrontOrigins = ec2.PrefixList.fromLookup(
    scope,
    "CloudFrontOrigins",
    {
      prefixListName: "com.amazonaws.global.cloudfront.origin-facing",
    },
  );
  const apiSecurityGroup = new ec2.SecurityGroup(scope, "ApiSecurityGroup", {
    vpc,
    description: "API: solo HTTP desde CloudFront",
    allowAllOutbound: true,
  });
  apiSecurityGroup.addIngressRule(
    ec2.Peer.prefixList(cloudFrontOrigins.prefixListId),
    ec2.Port.tcp(80),
    "HTTP desde CloudFront",
  );

  const userData = ec2.UserData.forLinux();
  userData.addCommands(
    ...apiUserData({
      region: Stack.of(scope).region,
      imageUri: image.imageUri,
      databaseSecretArn: database.secret!.secretArn,
      paymentSecretArn: paymentSecret.secretArn,
      logGroupName: logGroup.logGroupName,
      baseFeeInCents: fees.baseFeeInCents,
      deliveryFeeInCents: fees.deliveryFeeInCents,
    }),
  );

  const instance = new ec2.Instance(scope, "ApiInstance", {
    vpc,
    vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
    associatePublicIpAddress: true,
    instanceType: ec2.InstanceType.of(
      ec2.InstanceClass.T4G,
      ec2.InstanceSize.MICRO,
    ),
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
        deviceName: "/dev/xvda",
        volume: ec2.BlockDeviceVolume.ebs(16, {
          volumeType: ec2.EbsDeviceVolumeType.GP3,
          encrypted: true,
        }),
      },
    ],
  });
  database.connections.allowDefaultPortFrom(instance, "API hacia PostgreSQL");

  return { instance, logGroup };
}
