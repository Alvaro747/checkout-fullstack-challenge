import * as ec2 from "aws-cdk-lib/aws-ec2";
import type { Construct } from "constructs";

/** VPC en 2 zonas: subredes públicas (EC2) y aisladas (RDS). Sin NAT Gateway (~US$32/mes menos). */
export function createNetwork(scope: Construct): ec2.Vpc {
  return new ec2.Vpc(scope, "Vpc", {
    maxAzs: 2,
    natGateways: 0,
    subnetConfiguration: [
      { name: "public", subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
      {
        name: "database",
        subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
        cidrMask: 24,
      },
    ],
  });
}
