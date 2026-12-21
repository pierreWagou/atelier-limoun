import type { Schema, Struct } from '@strapi/strapi';

export interface ContactAcknowledgementEmail extends Struct.ComponentSchema {
  collectionName: 'components_contact_acknowledgement_emails';
  info: {
    displayName: 'Confirmation email';
    icon: 'envelope';
  };
  attributes: {
    intro: Schema.Attribute.Text;
    outro: Schema.Attribute.Text;
    subject: Schema.Attribute.String;
  };
}

export interface ContactField extends Struct.ComponentSchema {
  collectionName: 'components_contact_fields';
  info: {
    displayName: 'Form field';
    icon: 'pencil';
  };
  attributes: {
    kind: Schema.Attribute.Enumeration<
      ['text', 'email', 'tel', 'date', 'textarea', 'checkboxes']
    > &
      Schema.Attribute.Required;
    label: Schema.Attribute.String & Schema.Attribute.Required;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    options: Schema.Attribute.Text;
    placeholder: Schema.Attribute.String;
    required: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<false>;
  };
}

export interface ServiceDetail extends Struct.ComponentSchema {
  collectionName: 'components_prestation_details';
  info: {
    displayName: 'Detail';
    icon: 'information';
  };
  attributes: {
    image: Schema.Attribute.Media<'images'>;
    text: Schema.Attribute.RichText;
    title: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface ServiceFormule extends Struct.ComponentSchema {
  collectionName: 'components_prestation_formules';
  info: {
    displayName: 'Formula';
    icon: 'tag';
  };
  attributes: {
    description: Schema.Attribute.RichText;
    image: Schema.Attribute.Media<'images'>;
    kicker: Schema.Attribute.String;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    price: Schema.Attribute.String;
  };
}

export interface ServiceStep extends Struct.ComponentSchema {
  collectionName: 'components_prestation_steps';
  info: {
    displayName: 'Step';
    icon: 'list-ol';
  };
  attributes: {
    text: Schema.Attribute.Text;
    title: Schema.Attribute.String & Schema.Attribute.Required;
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
