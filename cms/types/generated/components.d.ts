import type { Schema, Struct } from '@strapi/strapi';

export interface ContactAcknowledgementEmail extends Struct.ComponentSchema {
  collectionName: 'components_contact_acknowledgement_emails';
  info: {
    displayName: 'Confirmation email';
    icon: 'envelope';
  };
  pluginOptions: {
    i18n: {
      localized: true;
    };
  };
  attributes: {
    intro: Schema.Attribute.Text &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    outro: Schema.Attribute.Text &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    subject: Schema.Attribute.String &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
  };
}

export interface ContactField extends Struct.ComponentSchema {
  collectionName: 'components_contact_fields';
  info: {
    displayName: 'Form field';
    icon: 'pencil';
  };
  pluginOptions: {
    i18n: {
      localized: true;
    };
  };
  attributes: {
    kind: Schema.Attribute.Enumeration<
      ['text', 'email', 'tel', 'date', 'textarea', 'checkboxes']
    > &
      Schema.Attribute.Required;
    label: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    options: Schema.Attribute.Text &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    placeholder: Schema.Attribute.String &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    required: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<false>;
  };
}

export interface ServiceDetail extends Struct.ComponentSchema {
  collectionName: 'components_prestation_details';
  info: {
    displayName: 'Detail';
    icon: 'information';
  };
  pluginOptions: {
    i18n: {
      localized: true;
    };
  };
  attributes: {
    image: Schema.Attribute.Media<'images'>;
    text: Schema.Attribute.RichText &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    title: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
  };
}

export interface ServiceFormule extends Struct.ComponentSchema {
  collectionName: 'components_prestation_formules';
  info: {
    displayName: 'Formula';
    icon: 'tag';
  };
  pluginOptions: {
    i18n: {
      localized: true;
    };
  };
  attributes: {
    description: Schema.Attribute.RichText &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    image: Schema.Attribute.Media<'images'>;
    kicker: Schema.Attribute.String &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    price: Schema.Attribute.String;
  };
}

export interface ServiceStep extends Struct.ComponentSchema {
  collectionName: 'components_prestation_steps';
  info: {
    displayName: 'Step';
    icon: 'list-ol';
  };
  pluginOptions: {
    i18n: {
      localized: true;
    };
  };
  attributes: {
    text: Schema.Attribute.Text &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
    title: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetPluginOptions<{
        i18n: {
          localized: true;
        };
      }>;
  };
}

export interface SharedSocialLink extends Struct.ComponentSchema {
  collectionName: 'components_shared_social_links';
  info: {
    displayName: 'Social link';
    icon: 'link';
  };
  attributes: {
    network: Schema.Attribute.Enumeration<
      ['instagram', 'email', 'facebook', 'pinterest', 'mariages', 'other']
    > &
      Schema.Attribute.Required;
    url: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

declare module '@strapi/strapi' {
  export namespace Public {
    export interface ComponentSchemas {
      'contact.acknowledgement-email': ContactAcknowledgementEmail;
      'contact.field': ContactField;
      'service.detail': ServiceDetail;
      'service.formule': ServiceFormule;
      'service.step': ServiceStep;
      'shared.social-link': SharedSocialLink;
    }
  }
}
