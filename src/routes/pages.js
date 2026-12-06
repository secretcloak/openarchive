'use strict';
const express = require('express');

const router = express.Router();

const CATEGORIES = [
  { slug: 'texts', name: 'Texts & Books' },
  { slug: 'audio', name: 'Audio' },
  { slug: 'video', name: 'Video' },
  { slug: 'images', name: 'Images' },
  { slug: 'software', name: 'Software' },
];

router.get('/', (req, res) => {
  res.render('pages/home', { title: 'Home', categories: CATEGORIES });
});

module.exports = router;
module.exports.CATEGORIES = CATEGORIES;
