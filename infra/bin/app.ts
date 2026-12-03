#!/usr/bin/env node
import * as path from 'node:path';
import { App } from 'aws-cdk-lib';
import { CheckoutStack } from '../lib/checkout-stack';

const paymentGatewayOrigin = process.env.PAYMENT_GATEWAY_ORIGIN;
if (!paymentGatewayOrigin || !/^https:\/\/[^/]+$/.test(paymentGatewayOrigin)) {
  throw new Error(
    'Falta PAYMENT_GATEWAY_ORIGIN (p. ej. https://sandbox.example.com): el origen HTTPS de la pasarela, ' +
      'sin ruta. Se usa en la CSP del frontend y no se versiona.',
  );
}

const app = new App();

new CheckoutStack(app, 'CheckoutStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? 'us-east-2',
  },
  paymentGatewayOrigin,
  siteDirectory: path.join(__dirname, '../../frontend/dist'),
  docsDirectory: path.join(__dirname, '../../docs'),
  description: 'Checkout FullStack Challenge: SPA (S3 + CloudFront), API (EC2) y PostgreSQL (RDS)',
});
