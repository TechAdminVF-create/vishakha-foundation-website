"""All copy for the Vishakha Foundation site, captured from the live site
(https://vishakha-foundation.netlify.app) on 20 Dec 2026.
Edit text here, then run:  python3 tools/build_site.py
"""

SITE = {
    "name": "Vishakha Foundation",
    "tagline": "Shaping Young Minds Together",
    "description": "Vishakha Foundation partners with schools and institutions on counselling, "
                   "career guidance, and emotional well-being programs for students, teachers, and parents.",
    "email": "info@vishakhafoundation.co.in",
    "phones": [("+91 70166 48075", "+917016648075"), ("+91 88376 84460", "+918837684460")],
    "website": "www.vishakhafoundation.co.in",   # confirmed by Shubhajit (registered with GoDaddy). Email moved to this domain on 31 Dec 2026.
    # Shown on the site without the building number and PIN code (Shubhajit, 25 Dec 2026). "address_short" is for the footer.
    "address": "Ashram Road, Nava Wadaj, Ahmedabad",
    "address_short": "Ashram Road, Nava Wadaj, Ahmedabad",
    # Legal details from the GST certificate (REG-06) and Udyam certificate. Vishakha Foundation is the trade name;
    # the business is a sole proprietorship whose legal name is Khyati Nayak ("Nayak Khyati" on the GST certificate).
    "legal": {"proprietor": "Khyati Nayak", "constitution": "Sole proprietorship",
              "gstin": "24HNWPK7932M1ZZ", "udyam": "UDYAM-GJ-01-0454119"},
    # Grievance Officer, shown on Contact, Terms and Privacy. Leave email/phone as None to show "To be added".
    "grievance": {"name": "Mr Rajiv Verma", "email": "admin.vishakhafoundation@gmail.com", "phone": "+91 79862 86612"},
    # Where security researchers send reports (Responsible Disclosure Policy). Swap for e.g. security@... when it exists.
    "security_email": "info@vishakhafoundation.co.in",
    "year": "2026",
    # How the booking form sends in preview mode (Contact and "Request a proposal" are always saved in the database):
    #   "email"   - opens the visitor's own email app with the message filled in (works on any host, e.g. Vercel)
    #   "netlify" - posts to Netlify Forms (only works when the site is hosted on Netlify)
    "forms": "email",
    # Client accounts and booking: "preview" (code shown on screen, nothing saved, requests by email) or
    # "live" (WhatsApp login code, real open times, Razorpay payment). Switch to "live" once WhatsApp and Razorpay
    # are approved and set up in Supabase.
    "accounts": "live",
    # The admin page's address (www.vishakhafoundation.co.in/<admin_path>). Nothing on the website links to it.
    # If you change it, change it in vercel.json too. It asks only for a password: admin_login is the one login behind it
    # in Supabase (it must also be the active email in private.admins).
    "admin_path": "admin",
    "admin_login": "admin.vishakhafoundation@gmail.com",
    # Database and logins (Supabase, Mumbai region). "url" is this site's own /sb/ path, which vercel.json forwards to
    # the project, so browsers never contact supabase.co directly. "key" is the PUBLISHABLE key, which is meant to be
    # public. Never put a secret key (sb_secret_...) here.
    "supabase": {"url": "/sb", "key": "sb_publishable_GLDSNwgzqqTNEz-L24KDtQ_uDDPuOD8",
                 "project": "https://fhnlpqvegzbwobptpwnh.supabase.co"},
    # Times on the expert portal and "Earliest available" are shown and entered in this time zone:
    # (IANA name, short label, offset from UTC). India has no daylight saving, so the offset is fixed.
    "timezone": ("Asia/Kolkata", "IST", "+05:30"),
}

NAV = [("About", "/about"), ("Our Services", "/services"), ("Blog", "/blog")]

# Drop-down under "Our Services" in the header (hover on desktop, tap the arrow on touch screens).
SERVICES_MENU = {
    "individuals": ("Individuals", "One-to-one sessions with our psychologists by video or voice call.", "Book a session"),
    "orgs_label": "Organisations",
    "orgs_text": "Programmes for the people you look after.",
    "all": ("All services", "/services"),
}

# ---------------------------------------------------------------- Footer (every page)
FOOTER = {
    "about_title": "About Vishakha Foundation",
    # {sessions}, {assessments}, {webinars} are filled from STATS so the numbers stay in step with the counters.
    "about": "Vishakha Foundation brings mental health experts to individuals, schools, colleges and organisations. "
             "We offer one-to-one counselling by video and voice call, psychometric assessments, career guidance, and well-being "
             "workshops for students, parents, teachers and teams. We have conducted more than {sessions} counselling sessions, "
             "{assessments} psychometric assessments and {webinars} webinars and seminars, and we partner with schools including "
             "Jawahar Navodaya Vidyalayas.",
    # Safety note (HTML). Checked Dec 2026: Tele-MANAS 14416 / 1-800-891-4416 (Govt of India, free, 24x7); 112 national emergency.
    "disclaimer": 'We are not a medical emergency service or a suicide prevention helpline. If you are thinking about suicide or feel unsafe, '
                  'please call Tele-MANAS on <a href="tel:14416">14416</a> or <a href="tel:18008914416">1-800-891-4416</a> (free, 24x7) '
                  'right away, or the emergency number <a href="tel:112">112</a> if you are in immediate danger.',
    "expert": {"title": "Expert Log In",
               "text": "For our psychologists and counsellors. Sign in to the Vishakha Foundation expert portal.",
               "button": "Expert Log In", "href": "/expert-login"},
    # Same order as YourDOST's footer row: site pages first, then the policies and Contact Us.
    "links": [("About", "/about"), ("Our Services", "/services"), ("Blog", "/blog"),
              ("Terms of Service", "/terms"), ("Privacy Policy", "/privacy"), ("Cancellation & Refund Policy", "/cancellation-refund"),
              ("Responsible Disclosure Policy", "/responsible-disclosure"), ("Contact Us", "/contact")],
}

# ---------------------------------------------------------------- Policy pages (linked from the footer)
# The text of each policy is in tools/legal/<slug>.md. {{tokens}} in it are filled from SITE when the site is built.
POLICIES = [  # slug, title, icon, one-line summary (used in the "Other policies" cards)
    ("terms", "Terms of Service", "file-text", "The rules for using our website and services."),
    ("privacy", "Privacy Policy", "lock-keyhole", "What we collect, why, and the rights you have."),
    ("cancellation-refund", "Cancellation & Refund Policy", "receipt-indian-rupee", "Rescheduling, cancelling and getting a refund."),
    ("responsible-disclosure", "Responsible Disclosure Policy", "shield-alert", "How to report a security issue to us."),
]
POLICY_UPDATED = "21 December 2026"
POLICY_UPDATED_LATER = {"privacy": "31 December 2026", "terms": "31 December 2026", "cancellation-refund": "31 December 2026"}   # policies changed after that date

# ---------------------------------------------------------------- Prices (expert cards, profiles, booking)
# Session types: video call and voice call, each with the expert's own fee (see EXPERTS). Chat sessions were dropped in Dec 2026.
SESSION_MINUTES = 45   # every session is 45 minutes (decided 21 Dec 2026; was 30–35). Keep in step with supabase/setup.sql.
SESSION_LENGTH = f"{SESSION_MINUTES} minutes"

# ---------------------------------------------------------------- Expert Log In (placeholder until the portal is built)
EXPERT_LOGIN = {
    "title": "Expert Portal",
    "lead": "For Vishakha Foundation psychologists and counsellors. Log in with the email you registered with us.",
    "points": [
        ("calendar-plus", "Share your availability", "Add the times you're free, and clients can book them."),
        ("calendar-check", "See every booking", "Upcoming and past sessions, with the client's details and concern."),
        ("lock-keyhole", "Approved experts only", "Only emails approved by our team can log in."),
    ],
    "no_access": "New to the team? Ask the admin to approve your email and set up your login.",
}

EXPERT_PORTAL = {
    "pw_notice": "You're still using the password the admin set up for you. Please choose your own.",
    "help": "Need a booking moved or cancelled, or something changed on your public profile? Contact the admin.",
    "add_note": "Clients can book these times. Every session is 45 minutes. Times closer than 2 hours away are hidden from clients.",
}

# ---------------------------------------------------------------- Contact page
CONTACT = {
    "hero": ("Contact Us", "Questions, bookings or partnerships, we're here to help."),
    "help_title": "Have a question or need assistance?",
    "help_text": "Send us a message, call or email, and our team will get back to you as soon as we can.",
}

# ---------------------------------------------------------------- Schools / Colleges / Corporates pages
# One entry per page at /services/<slug>. Service tuples: (icon, title, line, featured). The featured card is
# the one highlighted on the slides. photos are the large and the small one at the top of the page. card is the photo
# on the page's card at /services (without it, the card shows the large one); card_focus (optional, a CSS
# object-position) picks the part of it that the wider card shows. small_wide=True makes the small photo 16:9, for a
# wide group photo that would lose people at the sides. Keep every photo to one place on the site.
ORG_PAGES = [
    dict(slug="schools", title="Schools", type="School", audience="For Chairpersons, Principals, Teachers, Non-Teaching Staff and Parents",
         intro="Comprehensive counselling, career guidance, professional training, and well-being programmes designed to support students, "
               "teaching and non-teaching staff, and families, fostering a healthier, more supportive educational environment.",
         heading="What we provide for schools",
         card=("/assets/images/about/about-classroom.jpg", "Students in a classroom holding up Vishakha Foundation leaflets"),
         photos=[("/assets/images/services/schools-page-1.jpg", "A speaker presenting the Student Success & Parenting Excellence Program to a full hall"),
                 ("/assets/images/services/schools-page-2.jpg", "Teachers and staff in a group photo at Bal Bharati School, Rewa")],
         small_wide=True,
         services=[("graduation-cap", "Student counselling", "Emotional and academic support", False),
                   ("briefcase", "Career guidance", "Psychometrics and stream choice", False),
                   ("presentation", "Teacher training", "Classroom management and emotional intelligence", True),
                   ("users", "Parent workshops", "Bring families into the picture", False),
                   ("heart-pulse", "Well-being programmes", "Life skills and resilience", False),
                   ("clipboard-check", "Quality assessment", "Aligned with NEP 2020", False)],
         also=["Awareness events", "Crisis protocol", "Management reports"],
         org_label="School name", req_placeholder="e.g. career guidance for Classes 9–12, teacher training"),
    dict(slug="colleges", title="Colleges", type="College", audience="For deans, counselling cells, placement offices and faculty",
         intro="Counselling, student programmes and training that help your campus look after its students and staff.",
         heading="What we provide for colleges",
         card=("/assets/images/services/colleges.jpg", "College students in a group photo as a certificate is presented"), card_focus="50% 85%",
         photos=[("/assets/images/services/colleges-page-1.jpg", "Students and staff in a group photo at Sri Guru Granth Sahib World University"),
                 ("/assets/images/services/colleges-page-2.jpg", "Staff in matching grey blazers in a group photo with seated guests")],
         services=[("messages", "Counselling centre support", "On campus or online", True),
                   ("heart-pulse", "Student programmes", "Stress, exams and relationships", False),
                   ("chart-line", "Career and placement strategies", "Testing, counselling and interviews", False),
                   ("presentation", "Faculty and staff training", "Spotting distress and handling difficult talks", False),
                   ("handshake", "Peer-mentor training", "Students supporting students", False),
                   ("clipboard-check", "Reports for management", "Anonymised well-being insights", False)],
         also=["Awareness drives", "Orientation for first-year students", "Crisis protocol"],
         org_label="College name", req_placeholder="e.g. counselling centre support, faculty training"),
    dict(slug="corporates", title="Corporates & Communities", type="Corporates & Communities", audience="For HR heads, leaders and well-being teams",
         intro="Confidential support, training and assessments that help your people stay well and do their best work.",
         heading="What we provide for organisations",
         card=("/assets/images/services/corporates.jpg", "A participant speaking into a microphone during a workshop, with the facilitator at the lectern"),
         photos=[("/assets/images/services/corporates-page-1.jpg", "A facilitator speaking to professionals seated at round tables in a conference hall"),
                 ("/assets/images/services/corporates-page-2.jpg", "A facilitator doing an activity with cups of coloured liquid in front of a seated audience")],
         services=[("hand-heart", "EAP (Employee Assistance Programme)", "Confidential support for staff", True),
                   ("megaphone", "Workshops and webinars", "Stress, burnout and work-life balance", False),
                   ("users", "Leadership training", "Empathy, feedback and conflict", False),
                   ("clipboard-check", "Psychometric assessments", "Hiring, role fit and development", False),
                   ("briefcase-medical", "Mental health first aid", "In-house first responders", False),
                   ("chart-line", "Reports for HR", "Anonymised well-being insights", False)],
         also=["Emotional intelligence training", "Career transition support", "Critical-incident support"],
         org_label="Company name", req_placeholder="e.g. EAP for 200 employees, stress workshops"),
]
PROPOSAL_STEPS = [  # {org} is replaced with "school", "college" or "organisation"
    ("Share your needs", "Tell us about your {org} and what you're looking for."),
    ("Get a proposal", "We suggest a programme, timeline and cost that fit."),
    ("We deliver", "Our psychologists and trainers run the programme with you and keep you updated."),
]

# ---------------------------------------------------------------- Log in / sign up and My Account
# Sign-in is a front-end preview for now: no SMS is sent, the code is shown on screen, and accounts and
# bookings are kept in the visitor's own browser. assets/js/auth.js holds the one place to connect a real
# OTP service and database later.
LOGIN = {
    "title": "Log in or sign up",
    "lead": "One account to book sessions and keep track of them.",
    "points": [("calendar-check", "Book in a few taps", "Pick an expert, a mode and a time that suits you."),
               ("history", "All your sessions in one place", "See upcoming and past sessions, and the status of each request."),
               ("lock-keyhole", "Private and confidential", "Your sessions are confidential and your details are protected.")],
    "preview": "Preview: sign-in isn't connected to SMS yet, so your code appears on screen. Your details are saved in this browser only.",
}
ACCOUNT = {
    "preview": "Preview: accounts aren't connected to our booking system yet. What you see here is saved in this browser only, "
               "and our team still confirms each session by phone or email.",
}

# ---------------------------------------------------------------- Blog
# Articles live in tools/blog/<slug>.md (front matter + Markdown). Until the expert portal can publish them,
# add a file there and rebuild. author: "team" or an expert's slug from EXPERTS.
BLOG = {
    "title": "Stories, Tips & Guidance",
    "lead": "Write-ups from our psychologists and counsellors on mental health, studies, parenting and work.",
    "categories": [("tips", "Mental health tips", "lightbulb"), ("guidance", "Guidance", "heart-handshake"), ("stories", "Stories", "quote")],
    "empty": {"stories": "Stories from our experts are coming soon."},
    "team_author": ("Vishakha Foundation Team", "Psychologists and counsellors at Vishakha Foundation"),
}

# ---------------------------------------------------------------- Home
HERO = {
    # One entry per headline line: (text, accent). Words appear one by one, left to right;
    # the accent line is set in italic lime.
    "lines": [("Your Therapist,", False), ("Whenever You Need One", True)],
    "text": "Your mind shapes your work, your relationships, your health and the way you see yourself. "
            "We help you look after it in every part of life, with qualified psychologists who listen without judgement.",
    "video_desktop": "/assets/videos/hero-1080p.mp4",   # 1920x1080, 30 s loop, no audio
    "video_mobile": "/assets/videos/hero-720p.mp4",     # 720x1280 (upright), used on screens up to 900px wide
    "poster": "/assets/images/hero/hero-poster.jpg",    # first frame, shown while the video loads
}

WHY_US = [
    ("shield-check", "Proven Track Record",
     "Counselling, career guidance and teacher-training programs delivered with central government schools, including Jawahar Navodaya Vidyalayas."),
    ("sparkles", "Customized Solutions",
     "Research-based strategies shaped around each school, teacher and student, not a one-size-fits-all module."),
    ("users", "Experienced Team",
     "Psychologists, counsellors and educators with real experience in mental health, education and development."),
    ("heart-handshake", "Client-Centric Approach",
     "We work with schools, teachers and parents together, so the change lasts beyond the session."),
]

VALUES = [  # icon, title, text (used on Home and About)
    ("shield-check", "Integrity",
     "We believe in honesty, transparency, confidentiality, and ethical professional practice. We build trust through responsible and respectful services."),
    ("heart-handshake", "Compassion",
     "We listen without judgement and approach every individual with empathy, care, and understanding. Every person deserves to feel heard, valued, and supported."),
    ("lightbulb", "Self-discovery",
     "We help individuals understand themselves, recognise their strengths, explore their potential, and make meaningful choices with greater clarity and confidence."),
    ("sunrise", "Hope",
     "We believe that awareness, connection, and timely support can create a pathway through difficult times. We strive to nurture hope, resilience, and the belief that better possibilities are always worth working toward."),
]

STATS = [  # icon, value, label, suffix. "+" counts fill their ring relative to the largest count; "%" fills to that percent.
    ("messages", 5000, "Individual counselling sessions", "+"),
    ("clipboard-check", 3000, "Psychometric assessments conducted", "+"),
    ("presentation", 700, "Webinars and seminars conducted", "+"),
    ("users", 500, "Parent-teacher workshops", "+"),
    ("star", 85, "Users find our services useful", "%"),
]

# Home: "Our Distinguished Advisors" (from "Changes we need to make.docx", 23 Dec 2026).
# (name, [2-3 short phrases shown under the name], photo); photo None shows a placeholder until it arrives.
ADVISORS = [
    ("Dr. Deshbandhu Dadhich", ["Educationist", "Shiksha Bharati Puraskar Awardee"],
     "/assets/images/team/dr-deshbandhu-dadhich.jpg"),
    ("Dr. Sumit Bakshi", ["Consultant", "International Peace Award for awareness drives"],
     "/assets/images/team/dr-sumit-baksh.jpg"),
    ("Dr. Thirumagal V", ["Global Master Trainer", "Substance Use Disorders"],
     "/assets/images/team/dr-thirumangal.jpg"),
    ("Walter Peter", ["Expressive Art Therapist",
                      "India Book of Records – Record Holder for Maximum School Dramas Written and Directed"],
     "/assets/images/team/walter-peter.jpg"),
]

AFFILIATIONS = [  # file, alt, short label (About page)
    ("iaap.png", "Indian Association of Applied Psychology", "IAAP"),
    ("apa.png", "American Psychological Association", "APA"),
    ("skill-india-nsdc.png", "Skill India / NSDC", "NSDC"),
    ("gem.png", "Government e-Marketplace", "GeM"),
    ("msme.png", "Micro, Small & Medium Enterprises", "MSME"),
    ("iso.png", "ISO Certified", "ISO"),
]

TESTIMONIALS = [  # quote, name, organisation
    ("Our students got a lot of benefit from their career guidance counselling.", "Ms. Geeta", "JNV, Una (HP)"),
    ("Our organization benefited greatly from the training on emotional intelligence and communication skills. The sessions were professional, engaging, and left our team more connected and motivated.", "Director", "Balbharti School, Rewa (MP)"),
    ("The Quality Assessment Program was systematic, data-driven, and aligned with NEP 2020, giving clear feedback and categorization to identify improvement areas.", "Chairperson", "GD Public School, Aligarh (UP)"),
    ("This program showed that education is more than marks, focusing on resilience, creativity, and emotional well-being for students.", "Mr. Amit", "JNV, Kinnaur"),
    ("The training improved my classroom management, and the mirroring technique boosted student engagement.", "Principal", "JNV, Mansa (Punjab)"),
    ("Simple, clear, and life-changing — that's how I would describe the counseling experience.", "Chairperson", "Central Academy, Rewa (MP)"),
    ("I walked in not knowing what to expect, but the session completely changed my perspective. Everything felt so relatable and practical — I've actually started applying it in my daily life.", "Teacher", "Adharshila School, Palampur (HP)"),
    ("The workshops were exceptionally insightful. The way psychological concepts were connected with real-life classroom challenges was invaluable for both faculty and students.", "Faculty", "Sri Guru Granth Sahib World University, Punjab"),
]

CTA = {  # closing band on Home, Services and Team
    "title": "Support for Every Stage of Life",
    "text": "Whether you are one person looking for someone to talk to or an institution building a healthier culture, there is a place to start.",
}

# Home: "Why Choose Us?" cards (the Services page keeps WHY_US above)
HOME_WHY = [
    ("sprout", "Prevention, Awareness & Growth",
     "We believe mental wellness should begin before a crisis. Through awareness, education, psychological support, and wellness initiatives, we help people develop healthier ways of understanding and caring for their minds."),
    ("heart-handshake", "Care That Is Personal, Not Prescribed",
     "Every individual is different. We offer personalised support that considers your experiences, emotions, strengths, challenges, and goals."),
    ("clipboard-check", "Research-Based Impact",
     "Our programmes combine psychological expertise, research-based approaches, and practical implementation to create meaningful and measurable change."),
    ("users", "For Every Mind, At Every Stage of Life",
     "From young minds to adults, families, educators, and organisations, we work towards creating environments where mental well-being is understood, valued, and supported."),
]

# Home: "Our Services at a Glance" (two doors: individuals and organisations)
GLANCE = {
    "title": "Our Services at a Glance",
    "individuals": ("Individuals", "For one person who wants support, guidance or someone to talk to."),
    "organisations": ("Organisations", "For organisations that want to care for the people and community they serve."),
    "org_types": [("Schools", "School"), ("Colleges", "College"), ("Corporates & Communities", "Corporates & Communities")],  # (button label, form value)
}

# ---------------------------------------------------------------- About
ABOUT = {  # About page, from slides 20-23 of the website deck
    "title": ("Healthier minds, stronger people,", "kinder communities"),  # second part is set in italic lime
    "intro": "Vishakha Foundation works towards human development and a better quality of life across the lifespan. "
             "We support individuals, students, schools, corporates, educators and communities through counselling, psychological support, "
             "career guidance, workshops and wellness programmes.",
    "story": ["Vishakha Foundation grew from a deeply personal experience. The loss of someone very close to us to suicide showed us how much "
              "timely support, understanding, awareness and a safe space to seek help can matter.",
              "That experience inspired a commitment to build a place where people are heard without judgement, supported with compassion "
              "and guided towards healthier ways of coping with life’s challenges."],
    # The helpline box that sat under the story was removed (Shubhajit, 23 Dec): the footer on every page carries it.
    "beliefs": [  # (icon, short title, text from the deck)
        ("sprout", "More than solving problems",
         "Mental wellness is not only about addressing difficulties. It is also about prevention, awareness, growth, resilience and "
         "discovering one’s potential."),
        ("heart-handshake", "Evidence-informed and human-centred",
         "Through evidence-informed and human-centred approaches, we nurture healthier minds, stronger individuals, meaningful careers "
         "and more compassionate communities."),
        ("users", "Wherever people learn, work and live",
         "Our programmes reach beyond education into corporate wellness, staff development, community well-being and individual support, "
         "creating healthier and more supportive environments. We also collaborate with schools, including central government schools, "
         "on counselling, skill-building, teacher training and experiential learning."),
    ],
    "vision": ["We envision a world where everyone understands themselves, lives happily and finds purpose in life, and where talking about "
               "mental health is as natural as talking about physical health. Mental health concerns are rising, and no one should have to "
               "face them alone or in silence. We see a future free of stigma, where well-being is valued in every part of life."],
    "mission": ["Our mission is to break the stigma through open conversation, awareness and education, and to make caring, professional "
                "support easy to reach for people of every age and profession. We help people understand their own thoughts, emotions and "
                "strengths, and build the resilience, self-awareness and confidence to face life’s challenges.",
                "By bringing well-being into homes, workplaces, institutions and communities, we guide each person towards direction, "
                "purpose and a fulfilling life."],
}

# The stack of photos at the top of the About page and the gallery it opens, in the order they are shown.
# Each entry: (file, "work" or "news", short title, one sentence, description for people who can't see it).
# Every file has three sizes in site/assets/images/about/gallery/: <file>.webp (whole picture), <file>-card.webp (the part
# shown in the stack, 10:7 for photos) and <file>-thumb.webp (168x118). Keep every photo to one place on the site.
ABOUT_MEDIA = [
    ("training-session", "work", "Teacher training", "A training session with teachers in their school hall.",
     "A trainer speaking to rows of teachers seated in a school hall"),
    ("parents-programme", "work", "Student Success & Parenting", "Students and parents at our Student Success & Parenting Excellence Programme.",
     "A speaker with a microphone facing students, parents and officers seated in a hall"),
    ("leaflets", "work", "Mental health in the classroom", "Students with our leaflets on mental strength and better learning.",
     "Students in a classroom holding up Vishakha Foundation leaflets, with the trainer standing at the back"),
    ("news-jagran", "news", "Jagran, Rewa", "Teacher-training workshop on emotional resilience and mental well-being at Bal Bharati School.",
     "Hindi newspaper report with photos of a Vishakha Foundation workshop for teachers at Bal Bharati School"),
    ("theatre", "work", "Theatre in education", "Children join in during a live performance.",
     "A performer in a colourful costume on stage, with children sitting all around and raising their arms"),
    ("central-academy", "work", "Central Academy, Rewa", "With the team at Central Academy, Rewa (M.P.).",
     "Group photo of staff and guests under a Central Academy, Rewa banner"),
    ("welcome", "work", "A warm welcome", "Honoured with a traditional scarf at one of our programmes.",
     "A woman placing a traditional silk scarf around the shoulders of a smiling guest"),
    ("news-dainik-savera", "news", "Dainik Savera Times",
     "Report of 3 June 2026 on our session about teachers’ mental health at Sri Guru Granth Sahib World University.",
     "Hindi newspaper report about the Faculty Induction Programme 2026 at Sri Guru Granth Sahib World University"),
    ("faculty-induction", "work", "Faculty Induction Programme 2026", "At Sri Guru Granth Sahib World University, Fatehgarh Sahib.",
     "A speaker at the lectern in front of a Faculty Induction Programme 2026 banner"),
    ("bal-bharati", "work", "Bal Bharati School", "Teachers trying out an activity during a training session.",
     "Teachers seated at tables raising their arms during an activity"),
    ("news-swadesh", "news", "Swadesh, Rewa", "Career guidance session for Classes 9 to 12 at Bal Bharati School, 24 November 2025.",
     "Hindi newspaper report with a photo of a speaker addressing students seated on the ground"),
    ("classroom-observation", "work", "Classroom observation", "Sitting in on a lesson as part of a quality assessment.",
     "An observer with a laptop at the back of a classroom while a teacher takes the lesson"),
    ("heartfulness", "work", "On stage with Heartfulness", "Felicitated at a Heartfulness event.",
     "Three people on a stage, one holding a book and wearing a scarf, in front of a Heartfulness screen"),
    ("news-panchkula", "news", "Career workshop, Panchkula",
     "About 1,000 Class 10 students at a district career workshop, with a session on mental health and emotional balance.",
     "Hindi newspaper report with six photos of a career guidance workshop in a full auditorium"),
    ("staff-session", "work", "Staff training", "A hall full of staff joining in during a training session.",
     "A trainer walking between rows of staff who are pressing their palms together"),
    ("news-fatehgarh-sahib", "news", "Workshop, Fatehgarh Sahib", "A three-day mental health workshop for NSS volunteers at the university in Fatehgarh Sahib.",
     "Part of a Hindi newspaper report with a photo of the speaker at a three-day workshop"),
]

# ---------------------------------------------------------------- Services
# ---------------------------------------------------------------- Our Services (/services)
# The hub behind "Our Services" in the header: Individuals, then Organisations (Schools / Colleges / Corporates, which
# link to their own pages), then the programmes we run (PROGRAMS below).
SERVICES_HUB = {
    "hero": ("Our Services", "One-to-one support for individuals, and programmes for schools, colleges and organisations."),
    "ind_eyebrow": "For individuals",
    "ind_title": "One-to-one sessions",
    "ind_text": "Talk privately with one of our psychologists or counsellors about stress, studies, relationships, work, "
                "or anything else that's weighing on you.",
    "ind_points": ["Choose your expert, or answer a few questions and we'll suggest the right one",
                   "Pick a time that suits you", "Confidential, always"],
    "modes": [("video", "Video call", "Face to face over secure video, the closest thing to meeting in person."),
              ("phone-call", "Voice call", "Just your voice, no camera needed. Good if your internet isn't strong.")],
    "price_note": "Every session is 45 minutes. Fees depend on the expert.",
    "org_eyebrow": "For organisations",
    "org_title": "Programmes for the people you look after",
    "org_lead": "Choose your organisation to see what we offer. Each page has a short form to request a proposal.",
    "prog_title": "Programmes we run",
    "prog_lead": "Delivered in schools, colleges and organisations, and shaped around each one.",
}

PROGRAMS = [
    ("academic-reinforcement.jpg", "Academic Reinforcement Program",
     "Aptitude testing for students, teachers, and staff. These assessments help identify strengths, interests, and areas of growth, enabling informed career choices and professional development."),
    ("quality-assessment.jpg", "Quality Assessment Program",
     "A framework to identify teaching needs, map training requirements, and measure and monitor the learning process to create the apt learning environment in schools."),
    ("psychometric-assessment.jpg", "Psychometric Assessment Program",
     "We conduct various psychological tests to create a detailed profile of an individual's personality, emotions, behaviour and thinking patterns for better understanding and behavioural change."),
    ("spiritual-well-being.jpg", "Spiritual Well-Being",
     "Helping individuals cultivate inner peace, balance, and a deeper sense of purpose. Through guided practices and reflections, participants learn to manage stress, build resilience, and enhance overall mental and emotional harmony."),
    ("personality-development.jpg", "Personality Development Program",
     "Designed to enhance confidence, refine communication, develop a positive mindset, and strengthen interpersonal skills, helping individuals excel in both personal and professional life."),
    ("theatre-in-education.jpg", "Theatre in Education",
     "Using drama and role-play as powerful tools for learning. This approach helps students build creativity, confidence, and life skills through experiential learning."),
]

SESSIONS = [  # title, duration, description, checklist, featured
    ("Voice Call Session", "45 minutes",
     "A one-to-one conversation with a counsellor over a voice call. Suited to those who prefer to talk without being on camera.",
     ["One-to-one with a qualified counsellor", "No camera required", "Scheduled at a time that suits you", "Confidential"], False),
    ("Video Call Session", "45 minutes",
     "A face-to-face session over secure video, closest to an in-person consultation.",
     ["One-to-one with a qualified counsellor", "Face-to-face over secure video", "Scheduled at a time that suits you", "Confidential"], True),
    ("Session Package", "4 sessions",
     "A block of sessions with the same counsellor, for work that benefits from continuity.",
     ["Same counsellor throughout", "Voice or video, your choice each time", "Valid for 90 days", "Confidential"], False),
]

SERVICES_WHY = ("Over the years, our organization has built a proven track record of delivering impactful programs that support both academic and emotional development in students. We have successfully partnered with central government schools, including Jawahar Navodaya Vidyalayas, to implement structured counseling initiatives, career guidance sessions, and teacher training programs. Our work reflects a strong commitment to creating meaningful change, with measurable improvements in student engagement, resilience, and overall well-being. By combining research-based strategies with practical implementation, we have earned the trust of schools, educators, and stakeholders alike, establishing ourselves as a reliable partner in nurturing future-ready learners.")

# ---------------------------------------------------------------- Team
TEAM_INTRO = ("Psychologists, counsellors and trainers with expertise in counselling, career guidance and well-being. "
              "Search by name or choose an area of expertise to find the right person for you.")

PLACEHOLDER_SUMMARY = "A one-line introduction to this expert will appear here."
PLACEHOLDER_ABOUT = [
    "A short introduction to this expert will appear here. Add a few warm, plain-language sentences about how they work and who they help.",
    "A second paragraph can describe their approach, the settings they have worked in, and what clients can expect from a session.",
]

KHYATI_ABOUT = [
    "Khyati Nayak is a Psychologist and Co-Founder of Vishakha Foundation, with over 9 years of experience in psychological counselling, student support, and career guidance. She has conducted <strong>2,500+ individual counselling sessions</strong>, supporting students and individuals in navigating emotional, personal, academic, and career-related challenges.",
    "Her work also includes conducting <strong>workshops and awareness programmes for students and parents</strong>, focusing on emotional well-being, self-awareness, resilience, personal growth, and informed decision-making.",
    "With a strong foundation in Psychology and experience in career counselling, psychometric assessment, and student development, she combines psychological understanding with practical, personalised guidance. Her approach is empathetic, non-judgmental, and focused on helping individuals understand themselves, build confidence, and recognise their potential.",
    "As Co-Founder of Vishakha Foundation, she is committed to making mental health support more accessible and meaningful while creating a safe space where individuals can seek guidance, develop resilience, and move towards healthier and more fulfilling lives.",
]

NAVEEN_ABOUT = [
    "Naveen Kumar Mandhotra is a Member of the American Psychological Association (APA) and has received professional training in Cognitive Behaviour Therapy (CBT) from the Beck Institute, Philadelphia, USA. He is also an Internationally Certified Practitioner in De-addiction under the Colombo Plan and a Resource Person for the Nasha Mukt Bharat Abhiyan, Government of India.",
    "His areas of expertise include individual counselling, emotional regulation, anxiety and depression, personality assessment, relationship concerns, academic and behavioural issues, motivation, resilience, personal growth, and workplace well-being.",
    "Mr. Naveen has delivered 1,500+ workshops, training programmes, and awareness sessions and facilitated 3,000+ individual counselling sessions. He has worked with leading organisations including Johnson & Johnson, P&G, Colgate, Luminous, and Schneider Electric, etc., delivering programmes on mental health, emotional intelligence, stress management, personal development, communication, and employee well-being.",
    "As a Keynote Speaker and Resource Person, he has addressed professional and educational audiences on mental health, emotional intelligence, digital well-being, resilience, personal growth, and workplace well-being.",
    "Through Vishakha Foundation, Naveen works towards making psychological care and well-being accessible, practical, evidence-informed, and relevant to individuals, educational institutions, workplaces, and communities.",
]

# Experts on /team, in this order. Each card shows experience, languages and earliest availability (None = "To be added").
# education=None: no Education & Training section on the profile (the founders' choice, 31 Dec 2026).
# expertise: shown as "Areas of expertise" on the profile and used for the Expertise filter (see EXPERTISE_AREAS).
# Details for the eight experts in PROFILES.docx (Dec 2026); photos from the founders' WhatsApp messages.
# fee: the expert's fee in rupees for one video session; voice_fee: their fee for one voice call. Each expert sets both
# (Profiles.xlsx, 22 Dec 2026; Khyati, Naveen and Jaspreet, and most years of experience, from the team, 31 Dec 2026). fee None = not set yet ("Fee on request"
# on the site). modes: the session types offered, default video and voice; an expert with
# no voice_fee offers video only. supabase/fees.sql (written by the build) copies these into the database.
EXPERTS = [
    dict(slug="khyati-nayak", fee=2800, voice_fee=2500, name="Khyati Nayak", role="Co-Founder & Consultant Psychologist", photo=True, founder=True,
         years="9+ years", languages=["English", "Hindi", "Gujarati"], next_available=None, sessions="2,500+ counselling sessions",
         expertise=["Adolescent & Teenage Counselling", "Child & Adolescent Mental Health", "Anxiety & Stress Management",
                    "Emotional & Behavioural Counselling", "Self-Esteem & Confidence Building", "Peer Relationship Issues",
                    "Academic Counselling", "Career Guidance", "Parent Counselling", "Life Skills Development",
                    "Emotional Well-being", "Psychological Awareness & Workshops", "Eating Disorder", "OCD", "Bullying", "ADHD"],
         not_areas=["relationships"],   # "Peer Relationship Issues" is not about couples or marriage
         education=None,
         about=KHYATI_ABOUT, story_role="Co-Founder | Psychologist & Counselling Professional",
         blurb="Khyati is an experienced psychologist with over 9 years of expertise in adolescent mental health, psychological "
               "counselling, student development, and career guidance. She has conducted 2,500+ individual counselling sessions and "
               "facilitated workshops for students, parents, educational institutions, and defence organisations. Her work also "
               "includes Emotional Freedom Techniques (EFT), teacher quality assessment programmes, and appraisal-based evaluation "
               "and development initiatives. She focuses on emotional well-being, resilience, behavioural development, and informed "
               "decision-making through an empathetic, non-judgemental, and solution-oriented approach.",
         chips=["9+ years of experience", "2,500+ counselling sessions"]),
    dict(slug="naveen-mandhotra", fee=3000, voice_fee=2800, name="Naveen Mandhotra", role="Co-Founder & Consultant Psychologist", photo=True, founder=True,
         years="12+ years", languages=["English", "Hindi", "Punjabi"], next_available=None, sessions="3,000+ counselling sessions",
         expertise=["Cognitive Behaviour Therapy (CBT)", "Anxiety & Depression", "Stress Management",
                    "De-addiction & Substance Abuse", "Relationship Counselling", "Anger Management", "Emotional Regulation",
                    "Workplace Mental Health", "Personal Development", "Bullying", "Schizophrenia", "OCD", "Eating Disorder"],
         education=None,
         about=NAVEEN_ABOUT, story_role="Co-Founder & Consultant Psychologist",
         blurb="Naveen is a member of the American Psychological Association, trained in Cognitive Behaviour Therapy at the "
               "Beck Institute (USA), and internationally certified in de-addiction under the Colombo Plan. He has conducted "
               "1,500+ workshops and training programmes and 3,000+ counselling sessions, collaborating with leading organisations "
               "such as Johnson & Johnson, P&G, Colgate, and Schneider Electric. He is a Resource Person for the Nasha Mukt "
               "Bharat Abhiyan, Government of India, and the author of the book “Change Your Relationship with Your Thoughts”. "
               "His work focuses on emotional regulation, resilience, relationship concerns, and workplace well-being.",
         chips=["12+ years of experience", "1,500+ workshops & trainings", "3,000+ counselling sessions"],
         card_chips=["12+ years of experience", "4,500+ workshops & sessions"]),  # shorter set for the home card
    dict(slug="devika-sharma", fee=1000, voice_fee=800, name="Dr. Devika Sharma", role="Psychologist", photo=True,
         years="9+ years", languages=["English", "Hindi", "Dogri"], next_available=None,
         expertise=["Anxiety and stress management", "Depression and mood-related concerns", "Behaviour modification",
                    "Guilt, self-blame and emotional regulation", "Marital and relationship counselling", "Substance use and addiction counselling"],
         education=["Master's in Clinical Psychology", "PhD in Psychology"],
         about=["I am Devika Sharma, a psychologist with a PhD in Psychology and over 9 years of experience in mental health and counselling. "
                "My areas of expertise include anxiety, stress, depression, behaviour modification, guilt and emotional regulation, marital and "
                "relationship concerns, and substance use and addiction counselling.",
                "I believe in a client-centred approach, focusing on emotional well-being, positive behavioural change, and empowering "
                "individuals to develop healthy coping strategies."]),
    dict(slug="simran-solanki", fee=2000, voice_fee=1500, name="Simran Solanki", role="Clinical Psychologist (RCI licensed)", photo=True,
         years="5+ years", languages=["English", "Hindi"], next_available=None,
         expertise=["Anxiety, overthinking and related disorders", "Depression and mood-related difficulties", "OCD and related disorders",
                    "Trauma, emotional distress and stress-related concerns", "Relationship difficulties and interpersonal conflicts",
                    "Emotional regulation and anger management", "Self-esteem, self-confidence and identity concerns",
                    "Personality-related difficulties and maladaptive behaviour patterns", "Adjustment difficulties and life transitions",
                    "Attention-deficit/hyperactivity disorder (ADHD)", "Psychological assessment and diagnostic evaluation"],
         approaches=["Individual psychotherapy", "Cognitive Behavioural Therapy (CBT)", "Dialectical Behaviour Therapy (DBT)",
                     "Behavioural and cognitive interventions"],
         education=["M.Phil. in Clinical Psychology", "Diploma in Counselling Psychology",
                    "Clinical Psychologist, licensed by the Rehabilitation Council of India (RCI)"],
         about=["Hi, I'm Simran Solanki, an RCI-licensed Clinical Psychologist. I hold an M.Phil. in Clinical Psychology, a diploma in "
                "counselling psychology and additional professional degrees and certifications. I have experience of working across "
                "outpatient, inpatient and community-based mental health settings.",
                "I believe therapy is more than addressing symptoms or finding immediate solutions; it is a process of understanding "
                "oneself, exploring emotional experiences and making sense of the patterns that shape our thoughts, feelings and "
                "relationships. I view therapy as a space for meaningful self-exploration, emotional understanding and personal growth.",
                "My therapeutic approach is eclectic and evidence-based, and primarily rooted in psychoanalytic and person-centred "
                "perspectives. I draw on these principles to create a therapeutic relationship grounded in empathy, acceptance, "
                "authenticity and understanding.",
                "I strive to provide a safe, compassionate and non-judgemental space where individuals feel comfortable expressing "
                "themselves and exploring their experiences at their own pace. Every individual has a unique story, and therapy should "
                "honour their individuality, personal experiences and capacity for growth.",
                "My clinical experience includes working with individuals of various age groups with diverse mental health concerns, "
                "through psychological assessment and therapeutic interventions. I see therapy as a collaborative journey rather than "
                "a process of providing ready-made answers."]),
    dict(slug="manu-jain", fee=1500, voice_fee=1200, name="Manu Jain", role="Psychologist", photo=True,
         years="2+ years", languages=["Hindi", "English"], next_available=None,
         expertise=["Anxiety", "Stress management", "Emotional regulation", "Relationship concerns", "Trauma-informed counselling"],
         education=["Master of Arts in Clinical Psychology", "Therapist Training Program"],
         about=["Hi, I'm Manu Jain, a psychologist with a Master's degree in Clinical Psychology. I believe that every individual deserves a "
                "space where they can feel heard, understood and accepted without the fear of being judged. I strive to create a safe, "
                "empathetic and compassionate therapeutic environment where you can explore your thoughts, emotions and experiences at your own pace.",
                "My approach to therapy is collaborative, client-centred and trauma-informed. Understanding oneself is an important part of "
                "healing, and I aim to help people recognise emotional patterns, develop self-awareness and build healthier ways of coping "
                "with life's challenges.",
                "I don't believe therapy is about having all the answers; it's about having a space where you can begin to find your own. "
                "Together, we can work towards greater self-understanding, acceptance and meaningful change."]),
    dict(slug="sravani-gaddi", fee=1000, voice_fee=900, name="Sravani Gaddi", role="Psychological Counsellor", photo=True,
         years="8+ years", languages=["Telugu", "Hindi", "English"], next_available=None,
         expertise=["Addiction counselling", "Relapse prevention", "Co-occurring stress or anxiety", "Resilience building"],
         education=["MSc Clinical and Health Psychology, Bangor University (UK)",
                    "Post Graduate Diploma in Psychological Counselling, Osmania University",
                    "Universal Treatment Curriculum for Substance Use Disorders for Addiction Professionals in India",
                    "Substance Abuse Treatment Programme (NIMHANS)", "Certificate in Human Relations & Personality Development"],
         about=["I am a psychological counselling practitioner with an MSc in Clinical and Health Psychology. Over several years across the "
                "UK and India, I have supported young people and adults with emotional well-being, stress management, addiction recovery "
                "and career guidance, using empathetic, evidence-informed behavioural and solution-focused strategies.",
                "My goal is to create a safe, supportive space where clients feel heard and equipped to move forward with confidence."]),
    dict(slug="muskan-taparia", fee=1200, voice_fee=1000, name="Muskan Taparia", role="Counselling Psychologist", photo=True,
         years="3+ years", languages=["English", "Hindi", "Nepali"], next_available=None,
         expertise=["CBT-based interventions", "Behavioural management and interventions", "Emotional regulation and management",
                    "Child and adolescent mental health", "Stress, anxiety and emotional well-being"],
         education=["Bachelor's Degree in Applied Psychology", "Master's Degree in Clinical Psychology"],
         about=["Hi, I'm Muskan, a counselling psychologist with a Master's in Psychology and experience working in educational settings with "
                "children, adolescents, young adults and families.",
                "I believe counselling is a space where you should feel heard, understood and accepted without judgement. My approach is warm, "
                "empathetic and collaborative: we work together to understand what you're going through and find practical ways forward.",
                "I can support you with stress, anxiety, relationships, self-esteem, emotional regulation, academic or work-related challenges, "
                "life transitions and difficult emotions.",
                "You don't need to have everything figured out before reaching out. Sometimes a safe space to talk is the first step. I'm here "
                "to listen and help you make sense of what you're experiencing, at your own pace."]),
    dict(slug="trivendra-kumar-sharma", fee=1100, voice_fee=1100, name="Trivendra Kumar Sharma", role="Counselling Psychologist", photo=True,
         years="3+ years", languages=["Hindi"], next_available=None,
         expertise=["Stress and anxiety management", "Relationship and marriage counselling", "Breakup recovery and relationship distress",
                    "Loneliness and emotional well-being", "Self-confidence and self-esteem", "Work-life balance", "Life transitions and adjustment",
                    "Anger management and emotional regulation", "Personal growth and spiritual well-being"],
         approaches=["Cognitive Behavioural Therapy (CBT)", "Solution-focused techniques", "Client-centred approach"],
         education=["M.A. in Counselling Psychology", "Advanced Diploma in Cognitive Behavioural Therapy (CBT)",
                    "Certificate in Marriage, Couple & Family Therapy"],
         about=["I am a counselling psychologist with 3 years of experience in individual and couples counselling through independent "
                "practice and online counselling platforms. I work with people experiencing stress, anxiety, overthinking, relationship "
                "difficulties, emotional challenges, loneliness, low self-confidence and work-related concerns.",
                "My approach is integrative, with a primary focus on Cognitive Behavioural Therapy (CBT), solution-focused techniques and "
                "client-centred approaches. I aim to create a safe, empathetic and non-judgemental space where individuals and couples feel "
                "heard, understood and supported.",
                "My goal is to help clients develop emotional awareness, understand their thought and behaviour patterns, build healthier "
                "coping strategies, improve their relationships and work towards meaningful personal growth and emotional well-being."]),
    dict(slug="abhishek-jindal", fee=800, voice_fee=500, name="Abhishek Jindal", role="Counsellor", photo=True,
         years="1+ years", languages=["English", "Hindi", "Punjabi"], next_available=None,
         expertise=["Child and adolescent counselling", "Career guidance and counselling", "Stress management and emotional regulation",
                    "Self-esteem and confidence building", "Academic, behavioural and interpersonal concerns", "Psychometric and aptitude assessment",
                    "Cognitive behavioural techniques"],
         education=["M.A. Psychology, DAV College, Chandigarh (Panjab University)",
                    "Post Graduate Diploma in Guidance and Counselling, Dev Samaj College of Education, Chandigarh (Panjab University)",
                    "Training in Cognitive Behavioural Therapy (CBT) and Emotional Freedom Technique (EFT)",
                    "Training the Trainer Programme",
                    "Training in suicide prevention, drug awareness and counselling skills",
                    "Training in psychometric assessment, intelligence testing and career guidance"],
         about=["I have experience in individual counselling, adolescent mental health, psychological assessments, career guidance, "
                "emotional well-being and mental health awareness programmes.",
                "My approach is empathetic, client-centred and evidence-informed, using cognitive behavioural techniques and counselling "
                "interventions tailored to each person. I aim to provide a safe, confidential and non-judgemental environment that promotes "
                "emotional well-being, self-awareness, resilience and personal growth."]),
    dict(slug="archana-patel", fee=700, voice_fee=500, name="Archana Patel", role="Psychologist (Rehabilitation Psychology)", photo=True,
         years="6+ years", languages=["Hindi", "English"], next_available=None,
         expertise=["Emotional and psychological well-being", "Stress and anxiety management", "Self-esteem and confidence building",
                    "Family and parenting guidance", "Adjustment and behavioural concerns", "Academic and career guidance",
                    "Counselling for children, adolescents and adults", "Support for individuals with autism, ADHD and intellectual disabilities",
                    "Personal development and emotional regulation"],
         education=["Master of Arts (MA) in Psychology", "Post Graduate Diploma in Rehabilitation Psychology (PGDRP)"],
         about=["I am a psychology postgraduate with specialised training in Rehabilitation Psychology. I provide individual counselling and "
                "psychological support to children, adolescents and adults.",
                "My areas of interest include emotional well-being, stress management, self-confidence, family concerns, behavioural challenges, "
                "adjustment difficulties and personal development. I aim to provide a supportive, empathetic and non-judgemental environment "
                "where people can openly express their concerns and work towards better emotional well-being.",
                "I also have experience working with children with autism, ADHD and intellectual disabilities, focusing on their developmental, "
                "behavioural and functional needs."]),
    dict(slug="sargam-mittal", fee=2000, voice_fee=None, modes=["video"], name="Sargam Mittal", role="Associate Clinical Psychologist", photo=True,
         years="4+ years", languages=["Hindi", "English"], next_available=None,
         expertise=["Anxiety and mood disorders", "Stress management and emotional regulation", "Relationship and interpersonal issues",
                    "Personality-related concerns", "Psychotic spectrum disorders", "Cognitive and psychological assessments"],
         approaches=["Cognitive Behavioural Therapy (CBT)", "Dialectical Behaviour Therapy (DBT)"],
         education=["M.Sc. in Clinical Psychology", "Postgraduate Diploma in Clinical Psychology"],
         about=["I am Sargam Mittal, an Associate Clinical Psychologist with experience in providing psychological assessment, counselling "
                "and therapeutic interventions for individuals experiencing a range of emotional, behavioural and psychological concerns.",
                "My approach to therapy is empathetic, collaborative and client-centred, with an emphasis on creating a safe and "
                "non-judgemental space for individuals to express themselves. I use evidence-based therapeutic approaches, including "
                "Cognitive Behavioural Therapy (CBT), Dialectical Behaviour Therapy (DBT) and other relevant techniques, depending on "
                "each person's needs.",
                "I aim to help individuals develop healthier coping strategies, improve emotional well-being, enhance self-awareness and "
                "work towards meaningful personal growth."]),
    dict(slug="kamlesh-pisalkar", fee=2000, voice_fee=1000, name="Kamlesh Arvind Pisalkar",   # details: updated profiles sheet, 26 Dec 2026
         role="Clinical Psychologist, Child Development & Behaviour Specialist", photo=True,
         years="15+ years", languages=["Marathi", "Hindi"], next_available=None,
         expertise=["Counselling and psychotherapy", "Psychological assessment", "Mental health", "Inclusive education", "Disability",
                    "Children with autism, ADHD and intellectual disability"],
         approaches=["Discrete Trial Training (DTT)", "Individualised Education Plans (IEPs)", "Behaviour management", "Parent counselling"],
         education=["MA", "MPhil in Psychology", "Clinical Psychologist, registered with the Rehabilitation Council of India (RCI)"],
         about=["Kamlesh is an RCI-registered Clinical Psychologist specialising in child psychology, special education and mental health, "
                "with experience in psychological assessments, behaviour management and evidence-based interventions for children with "
                "neurodevelopmental disorders, including autism, ADHD and intellectual disability.",
                "Areas of expertise include Discrete Trial Training (DTT), Individualised Education Plans (IEPs), parent counselling and helping "
                "children carry new skills across play, the classroom and everyday routines at home, with a focus on promoting their "
                "independence and overall development."]),
    dict(slug="jaspreet", fee=2000, voice_fee=1500, name="Jaspreet Kaur", role="Psychologist", photo=True,
         years="10+ years", languages=["English", "Hindi", "Punjabi"], next_available=None,
         expertise=["Anxiety and stress management", "Depression and mood-related concerns", "Behaviour modification",
                    "Guilt, self-blame and emotional regulation", "Marital and relationship counselling", "Substance use and addiction counselling"],
         education=["MSc in Clinical Psychology"],
         about=["An experienced and dedicated Psychologist, she has been practising since 2016, with a strong commitment to promoting mental "
                "health, emotional well-being, and personal development. Over the years, she has worked towards understanding individual "
                "psychological needs and providing appropriate guidance and support through psychological assessments, counselling, and "
                "therapeutic interventions.",
                "Her approach focuses on creating a safe, empathetic, and non-judgmental environment where individuals feel comfortable "
                "exploring their concerns, understanding their emotions, and working towards meaningful change.",
                "With a belief in the importance of mental health across all stages of life, she strives to empower individuals with healthier "
                "coping strategies, emotional resilience, self-awareness, and the confidence to navigate life's challenges."]),
]
# Removed from Experts (23 Dec): Dr. Thirumangal, Deshbandhu Dadhich, Walter Peter (now advisors),
# Preeti Mehrotra, Neete Dave, Kaushika Nagda, Love, Bhranti Thaker. Also (29 Dec): Swati Sharma, Preet Pal.

# Expertise filter on /team: an expert appears under an area when one of their expertise lines (or their role) mentions a keyword,
# unless the expert's not_areas names that area.
EXPERTISE_AREAS = [
    ("anxiety", "Anxiety & Stress", ["anxiety", "stress", "overthinking"]),
    ("depression", "Depression", ["depression", "mood"]),
    ("relationships", "Relationships & Marriage", ["relationship", "marital", "marriage", "couple", "breakup", "interpersonal"]),
    ("emotions", "Emotional Regulation & Anger", ["emotional regulation", "anger"]),
    ("self-esteem", "Self-esteem & Confidence", ["self-esteem", "confidence"]),
    ("bullying", "Bullying", ["bully"]),
    ("trauma", "Trauma", ["trauma"]),
    ("children", "Children & Adolescents", ["child", "adolescent", "student"]),
    ("ocd", "OCD", ["ocd", "obsessive"]),
    ("family", "Family & Parenting", ["family", "parenting", "parent counselling"]),
    ("career", "Career Guidance", ["career"]),
    ("assessment", "Psychological Assessment", ["assessment", "psychometric", "diagnostic"]),
    ("addiction", "Addiction", ["addiction", "substance", "relapse"]),
    ("adhd-autism", "ADHD, Autism & Disabilities", ["adhd", "autism", "intellectual disab"]),
    ("work", "Workplace Stress", ["work-life", "workplace", "work-related"]),
    ("eating", "Eating Disorder", ["eating disorder"]),
    ("schizophrenia", "Schizophrenia", ["schizophrenia"]),
]
