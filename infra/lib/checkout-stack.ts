import { CfnOutput, Stack, StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";
import { createApi } from "./api";
import { createDatabase } from "./database";
import { createNetwork } from "./network";
import { createPaymentSecret } from "./payment-secret";
import { createSite } from "./site";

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

    const vpc = createNetwork(this);
    const database = createDatabase(this, vpc);
    const paymentSecret = createPaymentSecret(this);
    const { instance, logGroup } = createApi(this, {
      vpc,
      database,
      paymentSecret,
      fees: {
        baseFeeInCents: props.baseFeeInCents ?? 300_000,
        deliveryFeeInCents: props.deliveryFeeInCents ?? 1_000_000,
      },
    });
    const distribution = createSite(this, {
      apiInstance: instance,
      paymentGatewayOrigin: props.paymentGatewayOrigin,
      siteDirectory: props.siteDirectory,
      docsDirectory: props.docsDirectory,
    });

    const site = `https://${distribution.distributionDomainName}`;
    new CfnOutput(this, "SiteUrl", { value: site });
    new CfnOutput(this, "ArchitectureUrl", {
      value: `${site}/docs/arquitectura.html`,
    });
    new CfnOutput(this, "ApiDocsUrl", { value: `${site}/api/docs` });
    new CfnOutput(this, "PaymentSecretName", {
      value: paymentSecret.secretName,
    });
    new CfnOutput(this, "ApiInstanceId", { value: instance.instanceId });
    new CfnOutput(this, "ApiLogGroup", { value: logGroup.logGroupName });
  }
}
