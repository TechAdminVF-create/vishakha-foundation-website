# Vishakha Foundation: structure of the existing website

Captured from https://vishakha-foundation.netlify.app on 20 Dec 2026. The live site is a Next.js app; this folder holds a static copy of it with the same URLs.

## Sitemap

| URL | Page title | Purpose |
|---|---|---|
| `/` | Vishakha Foundation — Shaping Young Minds Together | Home |
| `/about` | About Us — Vishakha Foundation | Who we are, vision/mission, values, affiliations |
| `/services` | Our Programs — Vishakha Foundation | School programs, individual sessions, proposal CTA |
| `/contact` | Contact Us — Vishakha Foundation | Contact details + enquiry form |
| `/book` | Book a Session — Vishakha Foundation | Multi-step session booking |
| `/team` | Our Experts — Vishakha Foundation | Searchable/sortable expert directory (not in the main nav) |
| `/team/<slug>` | <Name> — Vishakha Foundation | Expert profile pages (20 of them) |

Deep links used across the site: `/book?expert=<slug>` (book a specific expert) and `/book?match=auto` (let us pick).

## Global elements (every page)

- **Splash loader**: full-screen teal with the wing logo, fades out on load.
- **Header** (fixed): logo + "Vishakha Foundation" · About · Our Services · Contact Us · buttons **Book a Session** (lime → `/book`) and **Get In Touch** (teal → `/contact`). It's transparent over the teal hero and turns white with dark text after scrolling.
- **Inner-page hero**: teal with a dot pattern and soft lime glows, a big curved bottom-right corner, the eyebrow "VISHAKHA FOUNDATION", an H1 and an optional intro line.
- **CTA band** (Home, Services, Team): "Care For Your People. Transformation For Your Institution." with both phone numbers, the email, the website and a **Get In Touch** button. The band has a curved top-left corner.
- **Footer**: logo, tagline "Shaping Young Minds Together", links (About, Our Services, Contact Us), email + 2 phones, "© 2026 Vishakha Foundation. All rights reserved."

## Home `/`

1. **Hero**: workshop photo with a diagonal teal panel. H1 "Shaping Young Minds Together", subline, buttons Book a Session / Get In Touch.
2. **"Live, Laugh, Love"**: custom video player (`/videos/demo.mp4`, a 5-second placeholder clip of a flower). It has play/pause, ±10s, seek, mute, volume and fullscreen.
3. **Why Choose Us?** (eyebrow "Why Us"): 4 icon cards: Proven Track Record, Customized Solutions, Experienced Team, Client-Centric Approach.
4. **Our Core Values** (eyebrow "What Matters To Us"): 4 flip cards ("Tap to explore"): Integrity, Holistic Growth, Innovation, Hope.
5. **Our Success Record** (eyebrow "By The Numbers"): 5 animated ring counters: 5,000+ counselling sessions · 3,000+ psychometric assessments · 700+ webinars/seminars · 500+ teacher training workshops · 250+ parent workshops.
6. **Advisory Panel & Team** (eyebrow "The People"): 2 co-founder cards (Khyati Nayak, Naveen Mandhotra) with **Read their story** pop-up bios. Under them, "Our Team" shows 3 members (Sargam Mittal, Walter Peter, Preeti Mehrotra) and a **View All** link to `/team`.
7. **Our Affiliations & Certifications** (eyebrow "Recognised & Certified"): auto-scrolling logo strip with IAAP, APA, Skill India/NSDC, GeM, MSME and ISO.
8. **You'll Love Working With Us** (eyebrow "Kind Words"): 8 testimonials in a 3-column masonry (JNV Una, Balbharti School Rewa, GD Public School Aligarh, JNV Kinnaur, JNV Mansa, Central Academy Rewa, Adharshila School Palampur, SGGS World University).
9. CTA band → footer.

## About `/about`

1. Hero "About Us" (no intro line).
2. **About Us**: classroom photo + headline "Vishakha Foundation (Shaping Young Minds Together) is a firm that assist you in determining your life's purpose…" + a paragraph on JNV work and NEP 2020.
3. **Our Vision & Mission** (teal section): two rows, each with a lime blob icon (eye / target) and a translucent card.
4. **Our Core Values**: the same 4 flip cards as Home.
5. **Our Affiliations & Certifications**: static grid of the 6 logos with short labels (IAAP, APA, NSDC, GeM, MSME, ISO).
6. No CTA band → footer.

## Services `/services`

1. Hero "Our Programs" + intro line.
2. **6 programs** in zig-zag rows with blob-shaped photos: Academic Reinforcement, Quality Assessment, Psychometric Assessment, Spiritual Well-Being, Personality Development, Theatre in Education.
3. **Individual Sessions** (eyebrow "One-To-One"): 3 pricing cards. They are Voice Call Session (45 min), **Video Call Session** (45 min, "Most chosen", teal) and Session Package (4 sessions, valid 90 days). Every price reads "—" with "Pricing on request". Below the cards sits a safety notice pointing to Tele-MANAS **14416**.
4. **Programs for schools and institutions** (teal): **Request a proposal** → `/contact`.
5. **Why Choose Us**: a long paragraph + the 4 reason chips.
6. CTA band → footer.

## Contact `/contact`

Hero "Get In Touch" + intro. Left: Contact Details (2 phones, email, website). Right: form with Name, Email, Phone, Age, Occupation, Gender, Message and a **Send message** button.

## Book `/book`

1. Hero "Book Your Session".
2. **Step 1**: two choices, "Let us select an expert for you" or "Select your own expert".
3. **Step 2** (only on the "select" path): grid of all 20 experts.
4. **Step 3**: "Choose your mode of contact". The options are Video Call, Phone Call and Chat Session, each priced "₹ —" with "Duration to be added". Picking one shows the next 7 days, then the slots 10:00 AM, 11:30 AM, 02:00 PM, 04:00 PM and 05:30 PM, which are marked as placeholders. **Continue** stays disabled until a slot is chosen.
5. **Step 4**: "Almost there". A summary line (e.g. "Video Call with Naveen Mandhotra · Mon, 21 Dec · 10:00 AM") sits above the same personal-details form, which adds an optional note field and a **Request this session** button.

## Team `/team` and profiles `/team/<slug>`

- Hero "Our Experts" + team intro paragraph. Search box (name/specialisation), sort **Featured / Name**.
- First card: **"Don't worry!"** → `/book?match=auto`. Then 20 expert cards, each with photo, role, "Ratings coming soon", a summary, facts, and **View Profile** / **Book a Session** buttons.
- Experts (featured order): Khyati Nayak, Naveen Mandhotra, Dr. Thirumangal, Deshbandhu Dadhich, Swati Sharma, Neete Dave, Sargam Mittal, Walter Peter, Preeti Mehrotra, Kamlesh Pisalkar, Preet Pal, Kaushika Nagda, Devika Sharma, Love, Bhranti Thaker, followed by 5 placeholders, "Expert Name 1" to "Expert Name 5".
- Profile page: back link, header card (photo, name, role, stars, summary, **Book a Session**, **Message**), facts (Experience*, Languages, Available on, Next appointment), then Skills, About, Education, Experience and Reviews panels. A "Similar Experts" sidebar shows the first 3 other experts.
- Only the two co-founders have real bios and stats. Every other profile is still placeholder text ("to be added").

## Content gaps on the live site

- Session prices and durations on `/book` ("₹ —", "Duration to be added").
- Expert skills, education, experience, languages, schedules, reviews, and 13 bios.
- 5 placeholder experts with no name or photo.
- The home video is a 5-second stock placeholder.
- The headline on About has a grammar slip ("a firm that assist you").

## Design system

- **Colours**: teal `#065B5E`, lime `#98D762`, ink `#0C2C2E`, body text `#4A6260`, eyebrow green `#3F6E1F` (or `#AAE66C` on teal), soft background `#F2F6F5`, border `#D8E4E4`.
- **Type**: Open Sans. Headings use ExtraBold (800). Eyebrows are 12px uppercase with wide letter-spacing, followed by a short lime underline bar under each section title.
- **Shapes**: 20–32px card radii, big 190–200px curved corners on the hero, CTA and proposal sections, organic "blob" photo frames, and a dot-grid texture on teal surfaces.
- **Icons**: Lucide line icons.
