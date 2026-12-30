/** Generated-style Database types for Supabase clients (Fase 1). */

export type UserRole = "admin" | "vendedor";

export type OrganizationRow = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type BusinessRow = {
  id: string;
  organization_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type UserRow = {
  id: string;
  auth_user_id: string;
  organization_id: string;
  business_id: string;
  role: UserRole;
  full_name: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
};

export type ContactRow = {
  id: string;
  organization_id: string;
  business_id: string;
  name: string;
  phone_e164: string | null;
  email: string | null;
  /** DNI / CE / pasaporte; usado al encolar Shalom. */
  document_number: string | null;
  /** Ciudad de envío leída del chat. */
  city: string | null;
  /** Agencia Shalom de destino leída del chat. */
  shalom_agency: string | null;
  created_at: string;
  updated_at: string;
};

export type PipelineRow = {
  id: string;
  organization_id: string;
  business_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type PipelineStageRow = {
  id: string;
  organization_id: string;
  business_id: string;
  pipeline_id: string;
  name: string;
  position: number;
  created_at: string;
  updated_at: string;
};

/** Yape payment lifecycle on leads. */
export type PaymentStatus =
  | "pendiente_adelanto"
  | "adelanto_ok"
  | "saldo_pendiente"
  | "pagado";

export type LeadRow = {
  id: string;
  organization_id: string;
  business_id: string;
  contact_id: string;
  pipeline_id: string;
  stage_id: string;
  title: string;
  /** Decimal currency units. PostgREST may return numeric as string. */
  amount: number | string | null;
  /** Adelanto Yape (PEN). */
  deposit_amount: number | string | null;
  payment_status: PaymentStatus | null;
  /** URL texto del pantallazo de depósito. */
  payment_proof_url: string | null;
  /** Ruta del pantallazo descargado de WhatsApp. No aprueba el pago. */
  payment_proof_path: string | null;
  /** Campos opcionales Shalom (guía / clave / tracking). */
  shalom_guide: string | null;
  shalom_key: string | null;
  shalom_tracking: string | null;
  created_at: string;
  updated_at: string;
};

/** Cola del worker Playwright (gestinexo-shalom-worker). */
export type ShalomJobType = "CREATE_SHIPMENT" | "TRACK_SHIPMENT";

export type ShalomJobStatus =
  | "PENDING"
  | "CLAIMED"
  | "SUCCEEDED"
  | "FAILED";

export type ShalomBrowserJobRow = {
  id: string;
  organization_id: string | null;
  business_id: string | null;
  lead_id: string | null;
  job_type: ShalomJobType;
  status: ShalomJobStatus;
  payload: Record<string, unknown>;
  result: Record<string, unknown>;
  error: string | null;
  worker_id: string | null;
  claimed_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ShalomBrowserJobEventRow = {
  id: string;
  job_id: string;
  event_type: string;
  message: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type MessageFlowMediaKind = "image" | "video";

export type MessageFlowRow = {
  id: string;
  organization_id: string;
  business_id: string;
  name: string;
  /** Un solo flujo activo por negocio: textos de oferta y media de confianza. */
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type MessageFlowStepRow = {
  id: string;
  organization_id: string;
  business_id: string;
  flow_id: string;
  position: number;
  body_text: string | null;
  media_kind: MessageFlowMediaKind | null;
  media_path: string | null;
  media_mime: string | null;
  created_at: string;
  updated_at: string;
};

export type MessageFlowStepMediaRow = {
  id: string;
  organization_id: string;
  business_id: string;
  flow_id: string;
  step_id: string;
  position: number;
  media_kind: MessageFlowMediaKind;
  media_path: string;
  media_mime: string | null;
  created_at: string;
};

export type WhatsAppConnectionRow = {
  id: string;
  organization_id: string;
  business_id: string;
  phone_number_id: string;
  display_phone_number: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppConversationRow = {
  id: string;
  organization_id: string;
  business_id: string;
  contact_id: string | null;
  customer_wa_id: string;
  customer_phone_e164: string | null;
  customer_name: string | null;
  active_flow_id: string | null;
  next_flow_step_index: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppMessageDirection = "inbound" | "outbound";

export type WhatsAppMessageStatus =
  | "received"
  | "sent"
  | "delivered"
  | "read"
  | "failed";

export type BusinessPaymentAccountRow = {
  id: string;
  organization_id: string;
  business_id: string;
  method: "yape" | "bcp" | "banco_nacion";
  holder_name: string | null;
  account_number: string | null;
  cci: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppMessageRow = {
  id: string;
  organization_id: string;
  business_id: string;
  conversation_id: string;
  contact_id: string | null;
  direction: WhatsAppMessageDirection;
  provider_message_id: string | null;
  message_type: string;
  body_text: string | null;
  media_path: string | null;
  media_mime: string | null;
  status: WhatsAppMessageStatus;
  error_message: string | null;
  created_at: string;
};

type TableDef<Row, Insert = Partial<Row> & Record<string, unknown>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      organizations: TableDef<
        OrganizationRow,
        { name: string; id?: string; created_at?: string; updated_at?: string }
      >;
      businesses: TableDef<
        BusinessRow,
        {
          organization_id: string;
          name: string;
          id?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      users: TableDef<
        UserRow,
        {
          auth_user_id: string;
          organization_id: string;
          business_id: string;
          role: UserRole;
          id?: string;
          full_name?: string | null;
          email?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      contacts: TableDef<
        ContactRow,
        {
          organization_id: string;
          business_id: string;
          name: string;
          id?: string;
          phone_e164?: string | null;
          email?: string | null;
          document_number?: string | null;
          city?: string | null;
          shalom_agency?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      pipelines: TableDef<
        PipelineRow,
        {
          organization_id: string;
          business_id: string;
          name: string;
          id?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      pipeline_stages: TableDef<
        PipelineStageRow,
        {
          organization_id: string;
          business_id: string;
          pipeline_id: string;
          name: string;
          id?: string;
          position?: number;
          created_at?: string;
          updated_at?: string;
        }
      >;
      leads: TableDef<
        LeadRow,
        {
          organization_id: string;
          business_id: string;
          contact_id: string;
          pipeline_id: string;
          stage_id: string;
          title: string;
          id?: string;
          amount?: number | null;
          deposit_amount?: number | null;
          payment_status?: PaymentStatus | null;
          payment_proof_url?: string | null;
          payment_proof_path?: string | null;
          shalom_guide?: string | null;
          shalom_key?: string | null;
          shalom_tracking?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      shalom_browser_jobs: TableDef<
        ShalomBrowserJobRow,
        {
          job_type: ShalomJobType;
          payload?: Record<string, unknown>;
          id?: string;
          organization_id?: string | null;
          business_id?: string | null;
          lead_id?: string | null;
          status?: ShalomJobStatus;
          result?: Record<string, unknown>;
          error?: string | null;
          worker_id?: string | null;
          claimed_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      shalom_browser_job_events: TableDef<
        ShalomBrowserJobEventRow,
        {
          job_id: string;
          event_type: string;
          id?: string;
          message?: string;
          metadata?: Record<string, unknown>;
          created_at?: string;
        }
      >;
      message_flows: TableDef<
        MessageFlowRow,
        {
          organization_id: string;
          business_id: string;
          name: string;
          id?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        }
      >;
      message_flow_steps: TableDef<
        MessageFlowStepRow,
        {
          organization_id: string;
          business_id: string;
          flow_id: string;
          id?: string;
          position?: number;
          body_text?: string | null;
          media_kind?: MessageFlowMediaKind | null;
          media_path?: string | null;
          media_mime?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      message_flow_step_media: TableDef<
        MessageFlowStepMediaRow,
        {
          organization_id: string;
          business_id: string;
          flow_id: string;
          step_id: string;
          media_kind: MessageFlowMediaKind;
          media_path: string;
          id?: string;
          position?: number;
          media_mime?: string | null;
          created_at?: string;
        }
      >;
      whatsapp_connections: TableDef<
        WhatsAppConnectionRow,
        {
          organization_id: string;
          business_id: string;
          phone_number_id: string;
          id?: string;
          display_phone_number?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      whatsapp_conversations: TableDef<
        WhatsAppConversationRow,
        {
          organization_id: string;
          business_id: string;
          customer_wa_id: string;
          id?: string;
          contact_id?: string | null;
          customer_phone_e164?: string | null;
          customer_name?: string | null;
          active_flow_id?: string | null;
          next_flow_step_index?: number;
          last_message_at?: string | null;
          last_message_preview?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      business_payment_accounts: TableDef<
        BusinessPaymentAccountRow,
        {
          organization_id: string;
          business_id: string;
          method: "yape" | "bcp" | "banco_nacion";
          id?: string;
          holder_name?: string | null;
          account_number?: string | null;
          cci?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      whatsapp_messages: TableDef<
        WhatsAppMessageRow,
        {
          organization_id: string;
          business_id: string;
          conversation_id: string;
          direction: WhatsAppMessageDirection;
          id?: string;
          contact_id?: string | null;
          provider_message_id?: string | null;
          message_type?: string;
          body_text?: string | null;
          media_path?: string | null;
          media_mime?: string | null;
          status?: WhatsAppMessageStatus;
          error_message?: string | null;
          created_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      is_business_member: {
        Args: { p_organization_id: string; p_business_id: string };
        Returns: boolean;
      };
      is_org_member: {
        Args: { p_organization_id: string };
        Returns: boolean;
      };
      bootstrap_new_tenant: {
        Args: {
          p_auth_user_id: string;
          p_email: string;
          p_full_name: string;
          p_organization_name: string;
          p_business_name: string;
        };
        Returns: {
          organization_id: string;
          business_id: string;
          membership_id: string;
          pipeline_id: string;
          default_stage_id: string;
          idempotent: boolean;
        };
      };
      yape_default_stage_names: {
        Args: Record<string, never>;
        Returns: string[];
      };
      apply_yape_pipeline_template: {
        Args: { p_pipeline_id: string };
        Returns: {
          pipeline_id: string;
          stages: string[];
        };
      };
      claim_shalom_browser_jobs: {
        Args: { p_worker_id: string; p_limit?: number };
        Returns: ShalomBrowserJobRow[];
      };
      complete_shalom_browser_job: {
        Args: {
          p_job_id: string;
          p_success: boolean;
          p_result?: Record<string, unknown>;
          p_error?: string | null;
        };
        Returns: undefined;
      };
      message_flow_media_tenant_ok: {
        Args: { object_name: string };
        Returns: boolean;
      };
      whatsapp_inbound_media_tenant_ok: {
        Args: { object_name: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
