export const FAYDA_CONSTANTS = {
  DEFAULT_SCOPES: 'openid profile email',
  DEFAULT_ACR_VALUES: 'mosip:idp:acr:generated-code mosip:idp:acr:linked-wallet mosip:idp:acr:biometrics',
  DEFAULT_CLAIMS_JSON: JSON.stringify({
    userinfo: {
      name: { essential: true },
      phone: { essential: true },
      email: { essential: true },
      picture: { essential: true },
      gender: { essential: true },
      birthdate: { essential: true },
      address: { essential: true },
    },
    id_token: {},
  }),
  CLIENT_ASSERTION_TYPE: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
  DEFAULT_ASSERTION_EXPIRY: '15m',
  TRANSACTION_TTL_MINUTES: 15,
};
