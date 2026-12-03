import { Duration } from "aws-cdk-lib";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import type { Construct } from "constructs";

/** Cabeceras de seguridad que CloudFront agrega a la SPA (HSTS, CSP, X-Frame-Options…) y a la API. */
export function createSecurityHeaders(
  scope: Construct,
  paymentGatewayOrigin: string,
) {
  const siteHeaders = new cloudfront.ResponseHeadersPolicy(
    scope,
    "SiteHeaders",
    {
      securityHeadersBehavior: {
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: {
          frameOption: cloudfront.HeadersFrameOption.DENY,
          override: true,
        },
        referrerPolicy: {
          referrerPolicy:
            cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        contentSecurityPolicy: {
          contentSecurityPolicy: [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data:",
            `connect-src 'self' ${paymentGatewayOrigin}`,
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
            "upgrade-insecure-requests",
          ].join("; "),
          override: true,
        },
      },
    },
  );

  // La API ya envía sus cabeceras con helmet (incluida una CSP compatible con Swagger);
  // aquí solo se fuerzan HSTS y nosniff.
  const apiHeaders = new cloudfront.ResponseHeadersPolicy(scope, "ApiHeaders", {
    securityHeadersBehavior: {
      strictTransportSecurity: {
        accessControlMaxAge: Duration.days(365),
        includeSubdomains: true,
        override: true,
      },
      contentTypeOptions: { override: true },
    },
  });
  return { siteHeaders, apiHeaders };
}
