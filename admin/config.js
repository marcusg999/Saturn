/* Per-site settings for the editor. If this site ever moves, change `repo`;
   `base` is the site's folder inside the repository ('' = the root). */
export default {
  siteName: 'Saturn',
  repo: { owner: 'marcusg999', repo: 'Saturn', branch: 'main' },
  base: '',                       // the site sits at the root of its repository
  files: [
    { name: 'site',  label: 'Site copy',  help: 'Every word on the page outside the slate.' },
    { name: 'slate', label: 'Slate & trailers', help: 'Projects, stills and trailers. Untick “Published” to hide a project.' }
  ],
  uploadsDir: 'assets/uploads',
  maxUploadMB: 50
};
