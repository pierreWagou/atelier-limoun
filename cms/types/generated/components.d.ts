import type { Schema, Struct } from '@strapi/strapi';

export interface PrestationFormule extends Struct.ComponentSchema {
  collectionName: 'components_prestation_formules';
  info: {
    displayName: 'Formule';
    icon: 'tag';
  };
  attributes: {
    description: Schema.Attribute.RichText;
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
      ['instagram', 'facebook', 'pinterest', 'other']
    > &
      Schema.Attribute.Required;
    url: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

declare module '@strapi/strapi' {
  export namespace Public {
    export interface ComponentSchemas {
      'prestation.formule': PrestationFormule;
      'prestation.step': PrestationStep;
      'prestation.testimonial': PrestationTestimonial;
      'shared.social-link': SharedSocialLink;
    }
  }
}
