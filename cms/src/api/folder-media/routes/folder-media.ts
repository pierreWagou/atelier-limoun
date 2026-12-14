// Custom read route, merged with the core router. No `auth: false`
// here: the list action goes through users-permissions and is granted to
// the public role in bootstrap (`cms/src/index.ts`), like the media
// metadata reads. Uploads themselves stay admin-only.
export default {
  routes: [
    {
      method: 'GET',
      path: '/folder-media',
      handler: 'folder-media.list',
    },
  ],
};
