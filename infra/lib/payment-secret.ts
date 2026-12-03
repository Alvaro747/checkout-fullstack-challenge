import { RemovalPolicy } from "aws-cdk-lib";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import type { Construct } from "constructs";

/** Se crea con un valor aleatorio; el valor real (JSON con URL y llaves) se carga con el CLI. */
export function createPaymentSecret(scope: Construct): secretsmanager.Secret {
  return new secretsmanager.Secret(scope, "PaymentGatewaySecret", {
    secretName: "checkout/payment-gateway",
    description:
      'URL y llaves de la pasarela de pagos: {"PAYMENT_API_URL","PAYMENT_PUBLIC_KEY","PAYMENT_PRIVATE_KEY","PAYMENT_INTEGRITY_KEY"}',
    removalPolicy: RemovalPolicy.DESTROY,
  });
}
