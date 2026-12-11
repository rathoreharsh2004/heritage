# Rathore Heritage Developers

The public website and admin panel are static pages. Firebase Authentication signs in administrators, Firestore stores published content and enquiries, and ImageKit serves uploaded images and videos. A Cloudflare Worker on the Free plan authorizes media uploads with Firebase ID tokens.

- [Public website](https://rathoreheritagedevelopers.com/)
- [Admin panel](https://rathoreheritagedevelopers.com/admin/)

## Local development

Install Node.js 22 or later, then run:

```sh
npm start
npm test
```

Open `http://127.0.0.1:5000/` or `http://127.0.0.1:5000/admin/`. The website bundles its default content. The admin panel uses the configured Firebase project.

Use Sections & Copy to edit page text, navigation, forms, and hero and consultancy media. Use the relevant content tab for projects, galleries, leaders, materials, services, or reviews. To replace media, open the content field, browse or upload, and save the content. Removing an item from the Media Library retains the CDN file so that published content can still display it.

See [Cloudflare, Firebase and ImageKit setup](FIREBASE_AND_IMAGEKIT_SETUP_GUIDE.md) for production configuration.
