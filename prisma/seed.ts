import {
  CommentStatus,
  CommentType,
  PrismaClient,
  ShareRole,
} from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_USERS = [
  {
    id: "user_alice",
    email: "alice@ajaia.dev",
    name: "Alice Chen",
    avatarColor: "#2563eb",
  },
  {
    id: "user_bob",
    email: "bob@ajaia.dev",
    name: "Bob Patel",
    avatarColor: "#059669",
  },
  {
    id: "user_carol",
    email: "carol@ajaia.dev",
    name: "Carol Reyes",
    avatarColor: "#7c3aed",
  },
] as const;

const OLD_STARTER_DOC_IDS = [
  "doc_product_spec",
  "doc_design_review",
  "doc_eng_notes",
];

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000);
const hoursAgo = (h: number) => new Date(now - h * 60 * 60_000);
const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60_000);

const SEED_DOCUMENTS = [
  {
    id: "doc_kyoto_trip",
    title: "Kyoto Autumn Trip Plan",
    ownerId: "user_alice",
    content: `<h1 style="text-align: center">Kyoto Autumn Trip Plan</h1>
<p style="text-align: center"><em>Five slow days of temples, coffee bars, and leaf-peeping in late November.</em></p>
<hr />
<h2>Route Overview</h2>
<ol>
  <li><strong>Day 1:</strong> Arrive via early train at 9:15 AM, check in near Kawaramachi, walk along the Kamo River.</li>
  <li><strong>Day 2:</strong> Sunrise walk at Fushimi Inari, lunch in Nishiki Market, sunset tea in Gion.</li>
  <li><strong>Day 3:</strong> <mark>Arashiyama bamboo grove</mark> before 8 AM, boat ride on Hozu River, ramen near Kyoto Station.</li>
</ol>
<h2>Packing Checklist</h2>
<ul>
  <li>Compact umbrella &amp; light rain shell</li>
  <li>Comfortable slip-on sneakers for temple floors</li>
  <li>ICOCA transit card (stored in phone wallet)</li>
  <li><s>Heavy DSLR tripod</s> — too bulky for crowded alleys</li>
</ul>
<blockquote>“Leave one afternoon completely unscheduled. The best Kyoto streets are always the ones you wander into by accident.”</blockquote>
<p><u>Reminder:</u> Book the <strong>Kamo River dinner table</strong> two weeks ahead.</p>`,
    shares: [
      { userId: "user_bob", role: ShareRole.EDITOR, createdById: "user_alice" },
      { userId: "user_carol", role: ShareRole.VIEWER, createdById: "user_alice" },
    ],
    versions: [
      {
        id: "ver_kyoto_1",
        title: "Kyoto Trip Notes",
        content: `<h1>Kyoto Trip Notes</h1>
<p>Four rough days in late November.</p>
<ol>
  <li>Day 1: Arrive in Kyoto and find the hotel.</li>
  <li>Day 2: Visit Fushimi Inari and Gion.</li>
</ol>
<ul>
  <li>Umbrella</li>
  <li>Heavy DSLR tripod</li>
</ul>`,
        savedById: "user_alice",
        label: "Initial version",
        createdAt: daysAgo(4),
      },
      {
        id: "ver_kyoto_2",
        title: "Kyoto Autumn Trip Plan",
        content: `<h1 style="text-align: center">Kyoto Autumn Trip Plan</h1>
<p style="text-align: center"><em>Five slow days of temples, coffee bars, and leaf-peeping in late November.</em></p>
<hr />
<h2>Route Overview</h2>
<ol>
  <li><strong>Day 1:</strong> Arrive via early train at 9:15 AM, check in near Kawaramachi, walk along the Kamo River.</li>
  <li><strong>Day 2:</strong> Sunrise walk at Fushimi Inari, lunch in Nishiki Market, sunset tea in Gion.</li>
  <li><strong>Day 3:</strong> <mark>Arashiyama bamboo grove</mark> before 8 AM, boat ride on Hozu River, ramen near Kyoto Station.</li>
</ol>
<h2>Packing Checklist</h2>
<ul>
  <li>Compact umbrella &amp; light rain shell</li>
  <li>Comfortable slip-on sneakers for temple floors</li>
  <li>Heavy DSLR tripod</li>
</ul>`,
        savedById: "user_bob",
        label: "Added Day 3 & packing details",
        createdAt: hoursAgo(18),
      },
      {
        id: "ver_kyoto_3",
        title: "Kyoto Autumn Trip Plan",
        content: `<h1 style="text-align: center">Kyoto Autumn Trip Plan</h1>
<p style="text-align: center"><em>Five slow days of temples, coffee bars, and leaf-peeping in late November.</em></p>
<hr />
<h2>Route Overview</h2>
<ol>
  <li><strong>Day 1:</strong> Arrive via early train at 9:15 AM, check in near Kawaramachi, walk along the Kamo River.</li>
  <li><strong>Day 2:</strong> Sunrise walk at Fushimi Inari, lunch in Nishiki Market, sunset tea in Gion.</li>
  <li><strong>Day 3:</strong> <mark>Arashiyama bamboo grove</mark> before 8 AM, boat ride on Hozu River, ramen near Kyoto Station.</li>
</ol>
<h2>Packing Checklist</h2>
<ul>
  <li>Compact umbrella &amp; light rain shell</li>
  <li>Comfortable slip-on sneakers for temple floors</li>
  <li>ICOCA transit card (stored in phone wallet)</li>
  <li><s>Heavy DSLR tripod</s> — too bulky for crowded alleys</li>
</ul>
<blockquote>“Leave one afternoon completely unscheduled. The best Kyoto streets are always the ones you wander into by accident.”</blockquote>
<p><u>Reminder:</u> Book the <strong>Kamo River dinner table</strong> two weeks ahead.</p>`,
        savedById: "user_alice",
        label: "Final draft",
        createdAt: hoursAgo(2),
      },
    ],
    comments: [
      {
        id: "cmt_kyoto_1",
        authorId: "user_carol",
        type: CommentType.SUGGESTION,
        status: CommentStatus.OPEN,
        quotedText: "early train at 9:15 AM",
        suggestedText: "Shinkansen at 7:45 AM",
        body: "Catching the earlier train gives us an extra morning hour before check-in crowds.",
        createdAt: minsAgo(45),
      },
      {
        id: "cmt_kyoto_2",
        authorId: "user_carol",
        type: CommentType.COMMENT,
        status: CommentStatus.OPEN,
        quotedText: "sunset tea in Gion",
        suggestedText: null,
        body: "Should we reserve the Uji matcha house right next to Yasaka Pagoda?",
        createdAt: minsAgo(25),
      },
      {
        id: "cmt_kyoto_3",
        authorId: "user_bob",
        type: CommentType.COMMENT,
        status: CommentStatus.RESOLVED,
        quotedText: "ICOCA transit card",
        suggestedText: null,
        body: "Confirmed ICOCA works directly in Apple Wallet now — no kiosk line needed.",
        createdAt: hoursAgo(12),
      },
    ],
  },
  {
    id: "doc_sourdough",
    title: "Weekend Sourdough Formula",
    ownerId: "user_bob",
    content: `<h1>Weekend Sourdough Formula</h1>
<p>A forgiving single-loaf country boule tuned for <code>78% hydration</code> and an overnight cold proof.</p>
<h2>Bakers Percentages</h2>
<ul>
  <li><strong>Bread flour:</strong> 400 g (80%)</li>
  <li><strong>Whole wheat flour:</strong> 100 g (20%)</li>
  <li><strong>Water (warm):</strong> 390 g (78%)</li>
  <li><strong>Active levain:</strong> 100 g (20%)</li>
  <li><strong>Fine sea salt:</strong> 10 g (2%)</li>
</ul>
<h2>Bake Schedule</h2>
<ol>
  <li>Autolyse flour and water for 45 minutes.</li>
  <li>Mix in levain and salt; perform 4 stretch-and-folds spaced 30 minutes apart.</li>
  <li>Shape loosely and refrigerate at 4°C for 14 hours.</li>
  <li>Preheat Dutch oven to 250°C and <mark>bake for 18 minutes</mark> with the lid on, then 20 minutes uncovered.</li>
</ol>
<p><em>Pro tip:</em> Wait at least 1 hour before slicing so the crumb finishes setting.</p>`,
    shares: [
      { userId: "user_alice", role: ShareRole.VIEWER, createdById: "user_bob" },
    ],
    versions: [
      {
        id: "ver_sourdough_1",
        title: "Weekend Sourdough Formula",
        content: `<h1>Weekend Sourdough Formula</h1>
<p>Basic loaf at 72% hydration.</p>
<ul>
  <li>Bread flour: 450 g</li>
  <li>Whole wheat flour: 50 g</li>
  <li>Water: 360 g</li>
  <li>Salt: 9 g</li>
</ul>`,
        savedById: "user_bob",
        label: "Initial version",
        createdAt: daysAgo(5),
      },
      {
        id: "ver_sourdough_2",
        title: "Weekend Sourdough Formula",
        content: `<h1>Weekend Sourdough Formula</h1>
<p>A forgiving single-loaf country boule tuned for <code>78% hydration</code> and an overnight cold proof.</p>
<h2>Bakers Percentages</h2>
<ul>
  <li><strong>Bread flour:</strong> 400 g (80%)</li>
  <li><strong>Whole wheat flour:</strong> 100 g (20%)</li>
  <li><strong>Water (warm):</strong> 390 g (78%)</li>
  <li><strong>Active levain:</strong> 100 g (20%)</li>
  <li><strong>Fine sea salt:</strong> 10 g (2%)</li>
</ul>
<h2>Bake Schedule</h2>
<ol>
  <li>Autolyse flour and water for 45 minutes.</li>
  <li>Mix in levain and salt; perform 4 stretch-and-folds spaced 30 minutes apart.</li>
  <li>Shape loosely and refrigerate at 4°C for 14 hours.</li>
  <li>Preheat Dutch oven to 250°C and <mark>bake for 18 minutes</mark> with the lid on, then 20 minutes uncovered.</li>
</ol>
<p><em>Pro tip:</em> Wait at least 1 hour before slicing so the crumb finishes setting.</p>`,
        savedById: "user_bob",
        label: "Bumped hydration to 78%",
        createdAt: hoursAgo(9),
      },
    ],
    comments: [
      {
        id: "cmt_sourdough_1",
        authorId: "user_alice",
        type: CommentType.SUGGESTION,
        status: CommentStatus.OPEN,
        quotedText: "bake for 18 minutes",
        suggestedText: "bake for 22 minutes",
        body: "At 250°C my cast iron gives a better oven spring with four extra lid-on minutes.",
        createdAt: hoursAgo(3),
      },
      {
        id: "cmt_sourdough_2",
        authorId: "user_bob",
        type: CommentType.COMMENT,
        status: CommentStatus.RESOLVED,
        quotedText: "Active levain",
        suggestedText: null,
        body: "Works best fed 1:2:2 roughly 5 hours before mixing.",
        createdAt: daysAgo(1),
      },
    ],
  },
  {
    id: "doc_desk_upgrade",
    title: "Home Office Desk Upgrade",
    ownerId: "user_carol",
    content: `<h1>Home Office Desk Upgrade</h1>
<p>Shortlist of clean, quiet gear to refresh the small corner study without cluttering cables.</p>
<h2>Shortlisted Picks</h2>
<ul>
  <li><strong>Desk frame:</strong> Dual-motor standing frame (140 × 70 cm walnut top)</li>
  <li><strong>Monitor arm:</strong> Gas-spring matte black single arm</li>
  <li><strong>Task lighting:</strong> Warm-dimming monitor light bar (<mark>2700K–4500K</mark>)</li>
  <li><strong>Audio:</strong> Compact bookshelf speakers with isolation pads</li>
</ul>
<h2>Cable Routing Plan</h2>
<ol>
  <li>Mount under-desk steel tray 8 cm behind the back edge.</li>
  <li>Bundle power bricks inside Velcro sleeves — no loose floor strips.</li>
  <li>Run one braided Thunderbolt cable up the right monitor arm joint.</li>
</ol>`,
    shares: [
      { userId: "user_alice", role: ShareRole.EDITOR, createdById: "user_carol" },
      { userId: "user_bob", role: ShareRole.EDITOR, createdById: "user_carol" },
    ],
    versions: [
      {
        id: "ver_desk_1",
        title: "Desk Ideas",
        content: `<h1>Desk Ideas</h1>
<ul>
  <li>Standing desk</li>
  <li>Monitor arm</li>
</ul>`,
        savedById: "user_carol",
        label: "Initial version",
        createdAt: daysAgo(3),
      },
      {
        id: "ver_desk_2",
        title: "Home Office Desk Upgrade",
        content: `<h1>Home Office Desk Upgrade</h1>
<p>Shortlist of clean, quiet gear to refresh the small corner study.</p>
<h2>Shortlisted Picks</h2>
<ul>
  <li><strong>Desk frame:</strong> Dual-motor standing frame (140 × 70 cm walnut top)</li>
  <li><strong>Monitor arm:</strong> Gas-spring matte black single arm</li>
  <li><strong>Task lighting:</strong> Desk lamp</li>
</ul>`,
        savedById: "user_bob",
        label: "Added dimensions",
        createdAt: hoursAgo(20),
      },
      {
        id: "ver_desk_3",
        title: "Home Office Desk Upgrade",
        content: `<h1>Home Office Desk Upgrade</h1>
<p>Shortlist of clean, quiet gear to refresh the small corner study without cluttering cables.</p>
<h2>Shortlisted Picks</h2>
<ul>
  <li><strong>Desk frame:</strong> Dual-motor standing frame (140 × 70 cm walnut top)</li>
  <li><strong>Monitor arm:</strong> Gas-spring matte black single arm</li>
  <li><strong>Task lighting:</strong> Warm-dimming monitor light bar (<mark>2700K–4500K</mark>)</li>
  <li><strong>Audio:</strong> Compact bookshelf speakers with isolation pads</li>
</ul>
<h2>Cable Routing Plan</h2>
<ol>
  <li>Mount under-desk steel tray 8 cm behind the back edge.</li>
  <li>Bundle power bricks inside Velcro sleeves — no loose floor strips.</li>
  <li>Run one braided Thunderbolt cable up the right monitor arm joint.</li>
</ol>`,
        savedById: "user_alice",
        label: "Added cable plan",
        createdAt: hoursAgo(4),
      },
    ],
    comments: [
      {
        id: "cmt_desk_1",
        authorId: "user_bob",
        type: CommentType.SUGGESTION,
        status: CommentStatus.ACCEPTED,
        quotedText: "Desk lamp",
        suggestedText: "Warm-dimming monitor light bar",
        body: "Saves desk footprint and cuts screen glare nicely.",
        createdAt: hoursAgo(14),
      },
      {
        id: "cmt_desk_2",
        authorId: "user_alice",
        type: CommentType.COMMENT,
        status: CommentStatus.OPEN,
        quotedText: "walnut top",
        suggestedText: null,
        body: "Check if matte oil finish is in stock — hides fingerprints way better than gloss.",
        createdAt: hoursAgo(1),
      },
    ],
  },
  {
    id: "doc_book_club",
    title: "Spring Reading List",
    ownerId: "user_alice",
    content: `<h1>Spring Reading List</h1>
<p>Personal reading queue for the next two months (kept private for now).</p>
<ol>
  <li><s>Piranesi — Susanna Clarke</s> <em>(Finished! 5/5)</em></li>
  <li><mark>A Gentleman in Moscow — Amor Towles</mark> <em>(Currently reading)</em></li>
  <li>The Remains of the Day — Kazuo Ishiguro</li>
  <li>Atomic Habits — revisit chapter 12 notes</li>
</ol>
<blockquote>“Not all books need to be rushed. A great sentence deserves a quiet margin note.”</blockquote>`,
    shares: [],
    versions: [
      {
        id: "ver_books_1",
        title: "Reading List",
        content: `<h1>Reading List</h1><ol><li>Piranesi — Susanna Clarke</li><li>A Gentleman in Moscow</li></ol>`,
        savedById: "user_alice",
        label: "Initial version",
        createdAt: daysAgo(6),
      },
      {
        id: "ver_books_2",
        title: "Spring Reading List",
        content: `<h1>Spring Reading List</h1>
<p>Personal reading queue for the next two months (kept private for now).</p>
<ol>
  <li><s>Piranesi — Susanna Clarke</s> <em>(Finished! 5/5)</em></li>
  <li><mark>A Gentleman in Moscow — Amor Towles</mark> <em>(Currently reading)</em></li>
  <li>The Remains of the Day — Kazuo Ishiguro</li>
  <li>Atomic Habits — revisit chapter 12 notes</li>
</ol>
<blockquote>“Not all books need to be rushed. A great sentence deserves a quiet margin note.”</blockquote>`,
        savedById: "user_alice",
        label: "Marked Piranesi complete",
        createdAt: hoursAgo(7),
      },
    ],
    comments: [],
  },
  {
    id: "doc_dotfiles",
    title: "Terminal Shortcuts Cheatsheet",
    ownerId: "user_bob",
    content: `<h1>Terminal Shortcuts Cheatsheet</h1>
<p>Handy one-liners kept around whenever setting up a fresh laptop.</p>
<h2>Git Cleanup</h2>
<pre><code>git fetch --prune
git branch --merged main | grep -v main | xargs git branch -d</code></pre>
<h2>Quick Disk Check</h2>
<pre><code>du -sh * | sort -hr | head -n 10</code></pre>
<p>Use <code>rg --hidden</code> instead of <code>grep</code> for faster code searches across repos.</p>`,
    shares: [
      { userId: "user_carol", role: ShareRole.EDITOR, createdById: "user_bob" },
    ],
    versions: [
      {
        id: "ver_dots_1",
        title: "Terminal Shortcuts",
        content: `<h1>Terminal Shortcuts</h1><pre><code>git fetch --prune</code></pre>`,
        savedById: "user_bob",
        label: "Initial version",
        createdAt: daysAgo(2),
      },
      {
        id: "ver_dots_2",
        title: "Terminal Shortcuts Cheatsheet",
        content: `<h1>Terminal Shortcuts Cheatsheet</h1>
<p>Handy one-liners kept around whenever setting up a fresh laptop.</p>
<h2>Git Cleanup</h2>
<pre><code>git fetch --prune
git branch --merged main | grep -v main | xargs git branch -d</code></pre>
<h2>Quick Disk Check</h2>
<pre><code>du -sh * | sort -hr | head -n 10</code></pre>
<p>Use <code>rg --hidden</code> instead of <code>grep</code> for faster code searches across repos.</p>`,
        savedById: "user_carol",
        label: "Added disk check & ripgrep tip",
        createdAt: hoursAgo(5),
      },
    ],
    comments: [
      {
        id: "cmt_dots_1",
        authorId: "user_carol",
        type: CommentType.COMMENT,
        status: CommentStatus.OPEN,
        quotedText: "xargs git branch -d",
        suggestedText: null,
        body: "Worth adding a Windows PowerShell equivalent at the bottom too?",
        createdAt: minsAgo(55),
      },
    ],
  },
];

async function main() {
  console.log("Seeding demo users...");
  for (const user of DEMO_USERS) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name, avatarColor: user.avatarColor },
      create: user,
    });
  }

  console.log("Removing superseded starter documents (if present)...");
  await prisma.document.deleteMany({
    where: { id: { in: OLD_STARTER_DOC_IDS } },
  });

  console.log("Seeding rich demo documents, shares, versions, and comments...");
  for (const doc of SEED_DOCUMENTS) {
    await prisma.document.upsert({
      where: { id: doc.id },
      update: {
        title: doc.title,
        content: doc.content,
        ownerId: doc.ownerId,
      },
      create: {
        id: doc.id,
        title: doc.title,
        content: doc.content,
        ownerId: doc.ownerId,
      },
    });

    for (const share of doc.shares) {
      await prisma.documentShare.upsert({
        where: {
          documentId_userId: {
            documentId: doc.id,
            userId: share.userId,
          },
        },
        update: {
          role: share.role,
          createdById: share.createdById,
        },
        create: {
          documentId: doc.id,
          userId: share.userId,
          role: share.role,
          createdById: share.createdById,
        },
      });
    }

    for (const version of doc.versions) {
      await prisma.documentVersion.upsert({
        where: { id: version.id },
        update: {
          title: version.title,
          content: version.content,
          label: version.label,
          savedById: version.savedById,
          createdAt: version.createdAt,
        },
        create: {
          ...version,
          documentId: doc.id,
        },
      });
    }

    for (const comment of doc.comments) {
      await prisma.documentComment.upsert({
        where: { id: comment.id },
        update: {
          type: comment.type,
          status: comment.status,
          body: comment.body,
          quotedText: comment.quotedText,
          suggestedText: comment.suggestedText,
          authorId: comment.authorId,
          createdAt: comment.createdAt,
        },
        create: {
          ...comment,
          documentId: doc.id,
        },
      });
    }
  }

  console.log("Seed completed successfully (3 users, 5 showcase documents).");
}

main()
  .catch((error) => {
    console.error("Failed to seed database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
