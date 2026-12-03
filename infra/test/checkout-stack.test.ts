import * as path from 'node:path';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { CheckoutStack } from '../lib/checkout-stack';

/**
 * Verifica sobre la plantilla generada (sin desplegar nada) las decisiones de seguridad
 * y de costo de la infraestructura.
 */
const synth = (siteDirectory = '/no/existe', docsDirectory?: string) => {
  const app = new App();
  const stack = new CheckoutStack(app, 'TestStack', {
    env: { account: '123456789012', region: 'us-east-1' },
    paymentGatewayOrigin: 'https://sandbox.example.com',
    siteDirectory,
    docsDirectory,
  });
  return Template.fromStack(stack);
};

describe('CheckoutStack', () => {
  const template = synth();
  const json = JSON.stringify(template.toJSON());

  it('does not create a NAT Gateway (≈ US$32/month saved)', () => {
    template.resourceCountIs('AWS::EC2::NatGateway', 0);
  });

  it('keeps PostgreSQL private, encrypted and on the smallest instance', () => {
    template.hasResourceProperties('AWS::RDS::DBInstance', {
      Engine: 'postgres',
      DBInstanceClass: 'db.t4g.micro',
      PubliclyAccessible: false,
      StorageEncrypted: true,
      MultiAZ: false,
      DeletionProtection: false,
    });
  });

  it('generates the database password in Secrets Manager', () => {
    template.hasResourceProperties('AWS::SecretsManager::Secret', {
      GenerateSecretString: Match.objectLike({
        SecretStringTemplate: '{"username":"checkout"}',
      }),
    });
  });

  it('creates the payment gateway secret without any real key in the template', () => {
    template.hasResourceProperties('AWS::SecretsManager::Secret', {
      Name: 'checkout/payment-gateway',
    });
    // Valores de llave reales: prefijo + cadena aleatoria larga (no nombres de variables como integrity_key).
    expect(json).not.toMatch(
      /prv_[A-Za-z0-9_]{16,}|pub_[A-Za-z0-9_]{16,}|integrity_[A-Za-z0-9]{16,}|events_[A-Za-z0-9]{16,}/,
    );
  });

  it('only allows HTTP from CloudFront to the API and PostgreSQL from the API: nothing open to the internet, no SSH', () => {
    const rules = Object.values(
      template.findResources('AWS::EC2::SecurityGroupIngress'),
    ).map((r) => (r as { Properties: Record<string, unknown> }).Properties);
    const inline = Object.values(
      template.findResources('AWS::EC2::SecurityGroup'),
    ).flatMap(
      (g) =>
        ((g as { Properties: { SecurityGroupIngress?: unknown[] } }).Properties
          .SecurityGroupIngress ?? []) as Record<string, unknown>[],
    );

    expect(inline).toEqual([]);
    expect(rules).toHaveLength(2);
    expect(rules).toContainEqual(
      expect.objectContaining({
        FromPort: 80,
        ToPort: 80,
        SourcePrefixListId: expect.any(String) as unknown,
      }),
    );
    expect(rules).toContainEqual(
      expect.objectContaining({
        SourceSecurityGroupId: {
          'Fn::GetAtt': [expect.stringMatching(/^ApiSecurityGroup/), 'GroupId'],
        },
      }),
    );
    for (const rule of rules) {
      expect(rule.CidrIp).toBeUndefined();
      expect(rule.FromPort).not.toBe(22);
    }
  });

  it('runs the API on a small ARM instance with IMDSv2 and an encrypted disk', () => {
    template.hasResourceProperties('AWS::EC2::Instance', {
      InstanceType: 't4g.micro',
      BlockDeviceMappings: [
        Match.objectLike({
          Ebs: Match.objectLike({ Encrypted: true, VolumeType: 'gp3' }),
        }),
      ],
    });
    template.hasResourceProperties('AWS::EC2::LaunchTemplate', {
      LaunchTemplateData: Match.objectLike({
        MetadataOptions: { HttpTokens: 'required' },
      }),
    });
  });

  it('serves the SPA from a private bucket (OAC) and the API under /api/* without cache', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
    template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        PriceClass: 'PriceClass_100',
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
        }),
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: 'api/*',
            ViewerProtocolPolicy: 'redirect-to-https',
            // Managed-CachingDisabled
            CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
          }),
        ],
      }),
    });
  });

  it('sends security headers and a CSP that only allows the payment gateway as an extra origin', () => {
    template.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: Match.objectLike({
        SecurityHeadersConfig: Match.objectLike({
          ContentSecurityPolicy: {
            ContentSecurityPolicy: Match.stringLikeRegexp(
              "connect-src 'self' https://sandbox\\.example\\.com;.*frame-ancestors 'none'",
            ),
            Override: true,
          },
          StrictTransportSecurity: Match.objectLike({
            AccessControlMaxAgeSec: 31_536_000,
          }),
        }),
      }),
    });
  });

  it('keeps container logs for one week only', () => {
    template.hasResourceProperties('AWS::Logs::LogGroup', {
      LogGroupName: '/checkout/api',
      RetentionInDays: 7,
    });
  });

  it('can be fully destroyed (test environment)', () => {
    template.hasResource('AWS::RDS::DBInstance', {
      DeletionPolicy: 'Delete',
    });
    template.hasResource('AWS::S3::Bucket', { DeletionPolicy: 'Delete' });
  });

  it('publishes the SPA: hashed assets cached for a year, pages always revalidated', () => {
    const withSite = synth(path.join(__dirname, '../placeholder'));
    withSite.resourceCountIs('Custom::CDKBucketDeployment', 2);
    withSite.hasResourceProperties('Custom::CDKBucketDeployment', {
      Include: ['assets/*'],
      Exclude: ['*'],
      Prune: false,
      SystemMetadata: { 'cache-control': 'public, max-age=31536000, immutable' },
    });
    withSite.hasResourceProperties('Custom::CDKBucketDeployment', {
      Exclude: ['assets/*'],
      Prune: false,
      SystemMetadata: { 'cache-control': 'no-cache' },
      DistributionPaths: ['/*'],
    });
  });

  it('publishes the architecture docs under /docs/ on the same domain', () => {
    const withDocs = synth(
      path.join(__dirname, '../placeholder'),
      path.join(__dirname, '../../docs'),
    );
    withDocs.resourceCountIs('Custom::CDKBucketDeployment', 3);
    withDocs.hasResourceProperties('Custom::CDKBucketDeployment', {
      DestinationBucketKeyPrefix: 'docs/',
      SystemMetadata: { 'cache-control': 'no-cache' },
      DistributionPaths: ['/docs/*'],
    });
    withDocs.hasOutput('ArchitectureUrl', {});
  });
});
