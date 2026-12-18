import type { Schema, Struct } from '@strapi/strapi';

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

export interface PrestationDetail extends Struct.ComponentSchema {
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

export interface PrestationFormule extends Struct.ComponentSchema {
  collectionName: 'components_prestation_formules';
  info: {
    displayName: 'Formule';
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

export interface PrestationStep extends Struct.ComponentSchema {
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

export interface PrestationTestimonial extends Struct.ComponentSchema {
  collectionName: 'components_prestation_testimonials';
  info: {
    displayName: 'Testimonial';
    icon: 'quote';
  };
  attributes: {
    author: Schema.Attribute.String;
    image: Schema.Attribute.Media<'images'>;
    quote: Schema.Attribute.Text & Schema.Attribute.Required;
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
      'contact.field': ContactField;
      'prestation.detail': PrestationDetail;
      'prestation.formule': PrestationFormule;
      'prestation.step': PrestationStep;
      'prestation.testimonial': PrestationTestimonial;
      'shared.social-link': SharedSocialLink;
    }
  }
}
