// Custom routes merge with the core router. No `auth: false` here: the
// submit action goes through users-permissions and is granted to the
// public role in bootstrap (`cms/src/index.ts`), keeping every CRUD
// action on this type admin-only.
export default {
  routes: [
    {
      method: 'POST',
      path: '/contact/submit',
      handler: 'contact-message.submit',
    },
  ],
};
