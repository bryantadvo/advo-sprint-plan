// Which advosy.app the scripts work on. Production unless ADVOSY_SITE=staging is set for the command:
//   ADVOSY_SITE=staging node login.js <email>     (staging.advosy.app, its own login and its own database)
// Every script that opens a page or builds a link uses BASE, so one command never mixes the two sites.
const SITE = process.env.ADVOSY_SITE === 'staging' ? 'staging' : 'prod';
const BASE = SITE === 'staging' ? 'https://staging.advosy.app' : 'https://advosy.app';
module.exports = { SITE, BASE };
