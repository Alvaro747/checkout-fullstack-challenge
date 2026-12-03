import { Duration, RemovalPolicy } from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as rds from "aws-cdk-lib/aws-rds";
import type { Construct } from "constructs";

/** PostgreSQL 16 en la subred aislada: cifrada, sin acceso público, la contraseña en Secrets Manager. */
export function createDatabase(
  scope: Construct,
  vpc: ec2.IVpc,
): rds.DatabaseInstance {
  return new rds.DatabaseInstance(scope, "Database", {
    engine: rds.DatabaseInstanceEngine.postgres({
      version: rds.PostgresEngineVersion.VER_16,
    }),
    instanceType: ec2.InstanceType.of(
      ec2.InstanceClass.T4G,
      ec2.InstanceSize.MICRO,
    ),
    vpc,
    vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
    databaseName: "checkout",
    credentials: rds.Credentials.fromGeneratedSecret("checkout"),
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
}
