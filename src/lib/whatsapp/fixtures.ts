/** Fixture payloads modeled after Meta WhatsApp Cloud API webhooks. No real tokens. */

export const FIXTURE_PHONE_NUMBER_ID = "10987654321";
export const FIXTURE_VERIFY_TOKEN = "gestinexo-verify-fixture";
export const FIXTURE_APP_SECRET = "gestinexo-app-secret-fixture";

export const inboundTextWebhookFixture = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "WABA_FIXTURE",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: {
              display_phone_number: "15551234567",
              phone_number_id: FIXTURE_PHONE_NUMBER_ID,
            },
            contacts: [
              {
                profile: { name: "María Lentes" },
                wa_id: "51987654321",
              },
            ],
            messages: [
              {
                from: "51987654321",
                id: "wamid.FIXTURE_INBOUND_1",
                timestamp: "1700000000",
                type: "text",
                text: { body: "Hola, quiero lentes" },
              },
            ],
          },
        },
      ],
    },
  ],
};

export const inboundStatusWebhookFixture = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "WABA_FIXTURE",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: {
              display_phone_number: "15551234567",
              phone_number_id: FIXTURE_PHONE_NUMBER_ID,
            },
            statuses: [
              {
                id: "wamid.FIXTURE_OUTBOUND_1",
                status: "delivered",
                timestamp: "1700000100",
                recipient_id: "51987654321",
              },
            ],
          },
        },
      ],
    },
  ],
};

export const cloudApiSendSuccessFixture = {
  messaging_product: "whatsapp",
  contacts: [{ input: "51987654321", wa_id: "51987654321" }],
  messages: [{ id: "wamid.FIXTURE_OUTBOUND_1" }],
};
