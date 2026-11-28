// src/app/features/site/sample-site.ts
// Example content shown at  /sample-church  so a church admin can see what a finished website looks like.
// Photos are free to use under the Unsplash License (https://unsplash.com/license).
const u = (id: string, w = 1600) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

export const SAMPLE_SITE = {
  slug: 'sample-church',
  church_name: 'Living Waters Chapel',
  logo_url: null as string | null,
  content: {
    color: '#5b2bb5',
    headline: 'Welcome to Living Waters Chapel',
    tagline: 'A family of faith, hope and love in the heart of Accra',
    hero_image: u('photo-1716666179273-a74f3018c72e', 2000),
    about:
      'Living Waters Chapel began in 2009 with twelve people meeting in a living room. Today we are a growing family of more than 400 members who gather every Sunday to worship, pray and serve our community.\n\nWhoever you are and wherever you are on your journey, there is a seat for you here.',
    mission:
      'To know Christ, to grow together in love, and to serve our neighbours with the hope of the gospel.',
    services: [
      { name: 'Sunday Worship Service', day: 'Sunday', time: '8:00 AM & 10:30 AM' },
      { name: 'Midweek Bible Study', day: 'Wednesday', time: '6:30 PM' },
      { name: 'Prayer & Fasting', day: 'Friday', time: '5:30 AM' },
      { name: 'Youth Fellowship', day: 'Saturday', time: '4:00 PM' },
    ],
    leaders: [
      { name: 'Rev. Daniel Mensah', role: 'Senior Pastor', photo: '' },
      { name: 'Pastor Abena Owusu', role: 'Associate Pastor', photo: '' },
      { name: 'Elder Kwame Boateng', role: 'Head of Ministries', photo: '' },
      { name: 'Sis. Esi Asante', role: 'Children’s Ministry Leader', photo: '' },
    ],
    announcements: [
      { title: 'Annual Thanksgiving Service', date: '2026-12-06', text: 'Join us as we give thanks for a year of God’s faithfulness. Bring a friend and stay for lunch.' },
      { title: 'Youth Christmas Carol Night', date: '2026-12-19', text: 'An evening of carols, drama and refreshments. Everyone is welcome.' },
      { title: 'New members class begins', date: '2026-11-29', text: 'Thinking of making Living Waters your church home? Our four-week class starts after the second service.' },
    ],
    gallery: [
      u('photo-1714991850840-ef17f8795355', 900),
      u('photo-1465848059293-208e11dfea17', 900),
      u('photo-1552997200-4eb4441f0852', 900),
      u('photo-1551759138-3a1d9214d973', 900),
      u('photo-1657882274075-6b8833682f03', 900),
      u('photo-1716666179273-a74f3018c72e', 900),
    ],
    address: '14 Palm Avenue, Osu, Accra, Ghana',
    phone: '+233 24 000 0000',
    email: 'hello@example.org',
    facebook: 'https://facebook.com/',
    instagram: 'https://instagram.com/',
    youtube: 'https://youtube.com/',
    give_url: '#',
    register_url: '#',
  },
};

export const SAMPLE_CREDITS =
  'Sample photos from Unsplash (free to use): Jonny Gios, Adam Bignell, Brandon Morgan, Luan Cabral, Josh Applegate and valikk.';

/** Example sermons for the sample website. The links go to YouTube's home page because these are only examples. */
export const SAMPLE_SERMONS = [
  { id: 's1', title: 'Faith That Moves Mountains', speaker: 'Pastor Daniel Mensah', sermon_date: '2026-11-22', series: 'Walking in Faith', description: 'What happens when we trust God beyond what we can see.', youtube_url: 'https://www.youtube.com/', youtube_id: 'sample', thumbnail_url: u('photo-1714991850840-ef17f8795355', 800), teaser_url: null },
  { id: 's2', title: 'The Power of a Thankful Heart', speaker: 'Pastor Abena Owusu', sermon_date: '2026-11-15', series: 'Walking in Faith', description: 'Gratitude changes how we see every season.', youtube_url: 'https://www.youtube.com/', youtube_id: 'sample', thumbnail_url: u('photo-1465848059293-208e11dfea17', 800), teaser_url: null },
  { id: 's3', title: 'Prayer That Gets Results', speaker: 'Pastor Daniel Mensah', sermon_date: '2026-11-08', series: 'Foundations', description: 'Simple, honest prayer that changes things.', youtube_url: 'https://www.youtube.com/', youtube_id: 'sample', thumbnail_url: u('photo-1552997200-4eb4441f0852', 800), teaser_url: null },
  { id: 's4', title: 'Serving With Joy', speaker: 'Elder Kofi Boateng', sermon_date: '2026-11-01', series: 'Foundations', description: 'Why serving others is the heart of our faith.', youtube_url: 'https://www.youtube.com/', youtube_id: 'sample', thumbnail_url: u('photo-1551759138-3a1d9214d973', 800), teaser_url: null },
  { id: 's5', title: 'Family Built on the Word', speaker: 'Pastor Abena Owusu', sermon_date: '2026-10-25', series: 'Family Matters', description: 'Building a home that honours God.', youtube_url: 'https://www.youtube.com/', youtube_id: 'sample', thumbnail_url: u('photo-1657882274075-6b8833682f03', 800), teaser_url: null },
  { id: 's6', title: 'Hope in Hard Seasons', speaker: 'Pastor Daniel Mensah', sermon_date: '2026-10-18', series: 'Family Matters', description: 'Holding on when life gets heavy.', youtube_url: 'https://www.youtube.com/', youtube_id: 'sample', thumbnail_url: u('photo-1716666179273-a74f3018c72e', 800), teaser_url: null },
];
