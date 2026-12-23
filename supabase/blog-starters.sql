-- =============================================================================
--  The starter articles (generated from tools/blog/: run python3 tools/build_site.py)
--
--  Run after admin.sql. They are added once: if there is, or ever was, an
--  article in the database, this does nothing, so deleted ones stay deleted.
-- =============================================================================

do $starters$
begin
  if exists (select 1 from public.posts) or exists (select 1 from private.activity where kind like 'post.%') then return; end if;
  insert into public.posts (slug, title, summary, category, author, icon, status, published_at, body) values
  ('talking-with-your-teenager', 'When your teenager seems "off": how to start the conversation', 'Mood swings are part of growing up, but sometimes they point to something more. How to notice the signs, start talking and keep the door open.', 'guidance', 'team', 'heart-handshake',
   'published', '2026-12-21T10:00:00+05:30', '<p>The teenage years bring big changes: in the body, in friendships and in how young people see themselves. Some moodiness and a wish for privacy are a normal part of growing up. But when a change lasts for more than a couple of weeks, or starts to affect school, sleep or friendships, it''s worth paying closer attention.</p>
<h2>Signs worth noticing</h2>
<ul>
<li>sleeping or eating much more, or much less, than usual</li>
<li>pulling away from friends, family or activities they used to enjoy</li>
<li>falling marks, or not wanting to go to school</li>
<li>irritability or anger that seems out of character</li>
<li>talking about feeling worthless, hopeless or like a burden</li>
</ul>
<p>One sign on its own is not a reason to panic. Look for patterns, and trust your sense that something has changed.</p>
<h2>Choose a calm moment</h2>
<p>Serious conversations often go better side by side than face to face. A drive, a walk or cooking together can feel less intense than sitting across a table. Avoid starting when either of you is rushed, tired or upset.</p>
<h2>Start with what you''ve noticed</h2>
<p>Describe what you''ve seen without judging it. For example: "You''ve seemed quieter this week, and you''ve stopped going to football. I''m not upset with you. I just want to know how you''re doing."</p>
<h2>Listen more than you talk</h2>
<p>Let them finish. Resist the urge to fix the problem straight away or to explain how you would handle it. Reflect back what you hear: "So you''re feeling left out by your friends at school. That sounds really hard." Feeling understood matters more than getting advice.</p>
<h2>Avoid shutting the conversation down</h2>
<p>Phrases like "you''re overthinking it", "everyone goes through this" or "you have nothing to be stressed about" can leave a young person feeling dismissed, even when they''re meant kindly.</p>
<h2>Keep the door open</h2>
<p>If they don''t want to talk, that''s okay. Let them know you''re there whenever they''re ready, and check in again in a few days. Small moments of everyday connection, such as a shared meal or a short chat at bedtime, build the trust that makes bigger conversations possible.</p>
<h2>Look after yourself too</h2>
<p>Supporting a struggling child is stressful. Talk to your partner, a friend or a counsellor about how you''re feeling. You''ll be better able to help when you have support yourself.</p>
<h2>When to get professional help</h2>
<p>Reach out to a counsellor if the changes last more than two weeks, get worse, or start affecting school, friendships or family life. Our psychologists work with young people and parents, and you can <a href="/book">book a session</a> for your child or for yourself.</p>
<p>If your child talks about self-harm or suicide, take it seriously. Stay with them, remove anything they could use to hurt themselves if you can, and get help straight away: call Tele-MANAS on <a href="tel:14416">14416</a> (free, 24x7) or the emergency number <a href="tel:112">112</a>.</p>'),
  ('exam-stress-seven-small-habits', 'Exam stress: seven small habits that make a big difference', 'A little pressure can sharpen your focus, but too much gets in the way. Simple habits to help you prepare calmly and do your best.', 'tips', 'team', 'graduation-cap',
   'published', '2026-12-21T10:00:00+05:30', '<p>Feeling nervous before an exam is normal. A little pressure can even help you focus. But when worry keeps you up at night, makes it hard to start studying or leaves you feeling sick on the day, it''s time to change a few habits. These seven are small, practical and easy to start this week.</p>
<h2>1. Make a plan you can follow</h2>
<p>Break each subject into small topics and spread them across the days you have left. Leave room for revision and for rest. A realistic plan that you stick to beats a perfect plan that you give up on by Wednesday.</p>
<h2>2. Study in short, focused blocks</h2>
<p>Work for 30 to 45 minutes, then take a 5 to 10 minute break. Keep your phone in another room while you study. You will cover more in four focused blocks than in a whole distracted afternoon.</p>
<h2>3. Protect your sleep</h2>
<p>Sleep is when your brain sorts and stores what you''ve learned. Most teenagers need eight to ten hours a night. Staying up all night before an exam usually costs more marks than it earns.</p>
<h2>4. Eat regularly and drink water</h2>
<p>Skipping meals makes it harder to concentrate. Keep a water bottle on your desk, and go easy on tea, coffee and energy drinks, especially in the evening.</p>
<h2>5. Move a little every day</h2>
<p>A 15-minute walk, a few stretches or some skipping releases tension and clears your head. Many students find that a short walk before revising helps them settle down.</p>
<h2>6. Learn one way to calm down quickly</h2>
<p>When you feel panic rising, try slow breathing: breathe in through your nose for a count of four, and out through your mouth for a count of six. Repeat for two minutes. Another option is to name five things you can see, four you can hear and three you can touch. Practise before exam day so it feels natural when you need it.</p>
<h2>7. Talk about it</h2>
<p>Share how you feel with a friend, a parent, a teacher or your school counsellor. Saying a worry out loud often makes it feel smaller, and you don''t have to manage everything on your own.</p>
<h2>On the day of the exam</h2>
<p>Get there early, read every question before you start, and begin with the ones you know. If your mind goes blank, put your pen down, take three slow breaths and move on to another question. You can always come back.</p>
<h2>When to ask for help</h2>
<p>Stress that won''t go away is a signal, not a weakness. Speak to someone if, for more than two weeks, you can''t sleep or eat properly, feel hopeless or have panic attacks. Our counsellors work with students every day, and you can <a href="/book">book a session</a> with one of them.</p>
<p>If you ever feel unsafe or think about harming yourself, please talk to someone straight away. Call Tele-MANAS on <a href="tel:14416">14416</a> (free, 24x7) or the emergency number <a href="tel:112">112</a>.</p>'),
  ('burnout-or-a-bad-week', 'Burnout or just a bad week? How to tell the difference', 'Everyone has tough weeks at work. Burnout builds slowly and doesn''t lift after a weekend off. How to spot it early, and what helps.', 'tips', 'team', 'briefcase',
   'published', '2026-12-21T10:00:00+05:30', '<p>Most people have weeks when work feels like too much: a deadline, a difficult client, a long run of meetings. Usually a good night''s sleep or a weekend away is enough to reset. Burnout is different. It builds up over months and doesn''t lift with a short break.</p>
<p>The World Health Organization describes burnout as the result of long-term workplace stress that hasn''t been managed well. It shows up in three ways: feeling drained of energy, feeling distant or cynical about your job, and feeling less effective at work.</p>
<h2>A bad week or burnout?</h2>
<p>A bad week is usually linked to something specific, and you feel better once it passes. Burnout tends to be constant. You might start dreading Monday on Saturday afternoon, feel tired even after a full night''s sleep, or notice that work you used to enjoy now feels pointless.</p>
<h2>Early signs to watch for</h2>
<ul>
<li>feeling exhausted most days, even after rest</li>
<li>dreading work, or feeling numb about it</li>
<li>getting irritated with colleagues or family more easily</li>
<li>making more mistakes, or finding it hard to concentrate</li>
<li>pulling away from people at work</li>
<li>frequent headaches, stomach problems or trouble sleeping</li>
<li>relying more on caffeine, alcohol or screens to get through the day</li>
</ul>
<h2>What helps</h2>
<p><strong>Name it.</strong> Admitting that you''re running on empty is the first step, not a sign of weakness.</p>
<p><strong>Set clear limits.</strong> Decide when your working day ends, and switch off notifications after that. Protect a lunch break away from your desk.</p>
<p><strong>Talk to your manager.</strong> Be specific about what''s on your plate and ask for help to prioritise. Many managers would rather know early.</p>
<p><strong>Rest properly.</strong> Sleep, time outdoors and regular movement help your body recover from stress.</p>
<p><strong>Reconnect with life outside work.</strong> Make time for people and activities that have nothing to do with your job.</p>
<p><strong>Use the support available.</strong> If your employer offers an Employee Assistance Programme (EAP), it is usually free and confidential. A counsellor can help you understand what''s driving the stress and what you can change.</p>
<h2>For managers and HR teams</h2>
<p>Burnout is rarely about one person''s resilience. Watch for patterns across a team, such as rising sick leave, missed deadlines or growing cynicism, and look at workload, clarity of roles and whether people feel safe to speak up. Our <a href="/services/corporates">workplace programmes</a> can help.</p>
<h2>When to seek help</h2>
<p>If exhaustion or low mood lasts for weeks, affects your health or relationships, or leaves you feeling hopeless, please speak to a professional. You can <a href="/book">book a confidential session</a> with one of our psychologists.</p>
<p>If you ever feel unsafe or think about harming yourself, call Tele-MANAS on <a href="tel:14416">14416</a> (free, 24x7) or the emergency number <a href="tel:112">112</a>.</p>');
  update private.activity a set at = p.published_at, detail = a.detail - 'by' from public.posts p where p.id = a.post_id;
end $starters$;
