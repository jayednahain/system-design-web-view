/* ==========================================================================
   levels.js — all course content. Edit this file to change text or add levels.
   No logic lives here except small helpers that build node and route lists.

   A level looks like:
   {
     title:   "HTML allowed: <b>bold</b> part",
     scale:   "Short line under the title",
     traffic: 700,                       // starting requests/second
     nodes:   [node(...), ...],          // boxes in the diagram
     routes:  [{ path: ["u","lb","a1"], weight: 0.5, oneWay: false }],
     extraEdges: [["db","r1"]],          // optional dashed lines
     story, breaks, gain, warn,          // HTML strings (warn is optional)
     resources: [["Name", "what it uses"]],
     words:     [["Word", "meaning"]],
     videos:    [["Video title", "Channel", "url"]]
   }
   Route weights in a level should add up to 1 (share of all traffic).
   ========================================================================== */
(function () {
  "use strict";

  /** YouTube search link: stays valid even if a video is re-uploaded. */
  function youtube(query) {
    return "https://www.youtube.com/results?search_query=" + encodeURIComponent(query);
  }

  /**
   * One box in the diagram.
   * kind: users | server | db | cache | lb | queue | cdn | limit | monitor
   * capacity: requests/second before it overloads (0 = not measured).
   */
  function node(id, kind, x, y, label, sublabel, capacity) {
    return { id: id, kind: kind, x: x, y: y, label: label, sublabel: sublabel || "", capacity: capacity || 0 };
  }

  /** Three app servers stacked vertically at column x. */
  function appServers(x, ys, capacity) {
    return ys.map(function (y, i) {
      return node("a" + (i + 1), "server", x, y, "App " + (i + 1), "", capacity);
    });
  }

  var APPS = ["a1", "a2", "a3"];

  /** Spread one route evenly over several app servers. */
  function fan(before, apps, after, weight, oneWay) {
    return apps.map(function (app) {
      return { path: before.concat([app], after), weight: weight / apps.length, oneWay: !!oneWay };
    });
  }

  var LEVELS = [
    {
      title: "How an app <b>talks</b>",
      scale: "Start here: one API call",
      traffic: 20,
      nodes: [
        node("u", "users", 80, 200, "Users", "phones & browsers"),
        node("s", "server", 400, 200, "Server", "runs your API", 120)
      ],
      routes: [{ path: ["u", "s"], weight: 1 }],
      story: "You open an app. Your phone sends a <b>request</b> (like <code>GET /profile</code>) over the internet to a <b>server</b>. The server runs your code, finds the data and sends back a <b>response</b>, usually JSON. That round trip is one API call.",
      breaks: "Nothing yet. But a server is just a computer with a limited amount of CPU, memory, disk and network. Push the slider to the right and watch its bar fill up.",
      gain: "Every level below exists because one of these four resources runs out. Learn to ask “which one is full?” and you can solve most system design problems.",
      gainTitle: "Key idea",
      resources: [["CPU", "Thinking: runs your code"], ["RAM", "Short-term memory, very fast"], ["Disk", "Long-term storage, slower"], ["Network", "The pipe in and out"]],
      words: [["Client", "the phone or browser that asks"], ["Server", "the computer that answers"], ["API", "the list of questions a server accepts"], ["Latency", "how long one round trip takes"], ["Throughput", "how many requests per second it can handle"]],
      videos: [["What is an API?", "ByteByteGo", youtube("ByteByteGo what is an API")], ["How the internet works", "explained", youtube("how the internet works in 100 seconds")]]
    },
    {
      title: "<b>One</b> server",
      scale: "About hundreds of users",
      traffic: 60,
      nodes: [
        node("u", "users", 80, 200, "Users"),
        node("s", "server", 380, 200, "One server", "code + database + files", 100)
      ],
      routes: [{ path: ["u", "s"], weight: 1 }],
      story: "Your code, your database and uploaded files all live on <b>one machine</b>. It’s cheap, simple and perfect for a new app.",
      breaks: "As requests grow, your code and the database fight for the same CPU and RAM. And if this one machine dies, <b>everything</b> dies. That’s called a single point of failure.",
      gain: "First move: buy a bigger machine (<b>vertical scaling</b>). It’s easy, but there’s a ceiling, and it’s still only one machine.",
      warn: "Keep backups of the database somewhere else from day one.",
      resources: [["CPU", "Shared by code and database"], ["RAM", "Shared, runs out first"], ["Disk", "Fills with photos and data"], ["Network", "Fine for now"]],
      words: [["Vertical scaling", "make one machine bigger"], ["Single point of failure", "one part that takes everything down"]],
      videos: [["Scale from zero to millions of users", "ByteByteGo", youtube("ByteByteGo scale from zero to millions of users")], ["Vertical vs horizontal scaling", "ByteByteGo", youtube("ByteByteGo vertical vs horizontal scaling")]]
    },
    {
      title: "Separate the <b>database</b>",
      scale: "About thousands of users",
      traffic: 150,
      nodes: [
        node("u", "users", 80, 200, "Users"),
        node("app", "server", 310, 200, "App server", "runs code", 160),
        node("db", "db", 530, 200, "Database", "PostgreSQL", 250)
      ],
      routes: [{ path: ["u", "app", "db"], weight: 1 }],
      story: "Move the database to its <b>own machine</b>. Now the app server only runs code, and the database server only stores and finds data. You can size each one for its job.",
      breaks: "There’s still only <b>one app server</b>. Push the traffic up: it turns red first. And if it crashes, the app is down.",
      gain: "Splitting jobs onto different machines is the first big idea of system design: each part can grow on its own.",
      resources: [["App server", "Mostly CPU"], ["Database", "RAM to keep hot data, fast disk"], ["Network", "A small extra hop between them (~1 ms)"]],
      words: [["App tier", "the machines that run code"], ["Data tier", "the machines that store data"]],
      videos: [["SQL vs NoSQL explained", "ByteByteGo", youtube("ByteByteGo SQL vs NoSQL")], ["Scale from zero to millions of users", "ByteByteGo", youtube("ByteByteGo scale from zero to millions of users")]]
    },
    {
      title: "Load balancer + <b>many</b> app servers",
      scale: "About tens of thousands of users",
      traffic: 420,
      nodes: [
        node("u", "users", 60, 200, "Users"),
        node("lb", "lb", 185, 200, "Load balancer", "sends to a free copy", 10000)
      ].concat(appServers(335, [110, 200, 290], 300), [
        node("db", "db", 535, 200, "Database", "still just one", 500)
      ]),
      routes: fan(["u", "lb"], APPS, ["db"], 1),
      story: "Run <b>several copies</b> of your app. A <b>load balancer</b> sits in front and sends each request to whichever copy is free. If one copy dies, the others keep working. Adding copies is called <b>horizontal scaling</b>.",
      breaks: "Every copy still asks the <b>same single database</b>. Slide the traffic up: the database turns red long before the app servers do.",
      gain: "Now the app tier can grow without limit. Just add more copies.",
      warn: "<b>Servers must be stateless.</b> Don’t keep logins (sessions) in one server’s memory: the next request may land on a different copy, and the user gets logged out. Keep sessions in a shared store like Redis, or use a token (JWT).",
      resources: [["Load balancer", "Network, very light work"], ["App servers", "CPU, spread across copies"], ["Database", "Getting heavy: every copy asks it"]],
      words: [["Horizontal scaling", "add more machines"], ["Round robin", "take turns: 1, 2, 3, 1, 2, 3…"], ["Health check", "the balancer pings servers and skips dead ones"], ["Stateless", "the server remembers nothing between requests"]],
      videos: [["What is a load balancer?", "ByteByteGo", youtube("ByteByteGo what is a load balancer")], ["Stateful vs stateless servers", "explained", youtube("stateful vs stateless architecture explained")]]
    },
    {
      title: "Add a <b>cache</b>",
      scale: "About hundreds of thousands of users",
      traffic: 700,
      nodes: [
        node("u", "users", 60, 200, "Users"),
        node("lb", "lb", 185, 200, "Load balancer", "", 10000)
      ].concat(appServers(335, [110, 200, 290], 300), [
        node("cache", "cache", 535, 110, "Cache", "Redis · in RAM", 20000),
        node("db", "db", 535, 290, "Database", "", 500)
      ]),
      routes: fan(["u", "lb"], APPS, ["cache"], 0.85).concat(fan(["u", "lb"], APPS, ["db"], 0.15)),
      story: "Most people ask for <b>the same things</b>: the home feed, top products. Keep those answers in memory (<b>Redis</b>). Memory answers in under 1 ms; a database often takes tens of ms. Here, 85% of requests stop at the cache and the database barely notices.",
      breaks: "Some work is slow no matter what, like sending an email or resizing a photo. While it runs, the user is stuck waiting.",
      gain: "Same traffic that turned the database red at level 3 now leaves it green.",
      warn: "<b>Cache invalidation:</b> when data changes, the copy in the cache is now wrong. Give every entry a <b>TTL</b> (expire after N seconds) or delete the key when you write. Also watch for a <b>stampede</b>: a popular key expires and thousands of requests hit the database at once.",
      resources: [["Cache", "RAM, lots of it"], ["Database", "Rests: only cache misses reach it"], ["App servers", "CPU, now the busiest part"]],
      words: [["Cache hit / miss", "found in cache / had to ask the database"], ["TTL", "time to live: when a cached copy expires"], ["Cache-aside", "app checks cache, on miss reads DB and saves to cache"], ["Eviction (LRU)", "when RAM is full, drop the least recently used"]],
      videos: [["Cache systems every developer should know", "ByteByteGo", "https://www.youtube.com/watch?v=dGAgxozNWFE"], ["Caching pitfalls every developer should know", "ByteByteGo", youtube("ByteByteGo caching pitfalls every developer should know")]]
    },
    {
      title: "Slow jobs go to a <b>queue</b>",
      scale: "Same users, faster replies",
      traffic: 700,
      nodes: [
        node("u", "users", 55, 200, "Users"),
        node("lb", "lb", 175, 200, "Load balancer", "", 10000)
      ].concat(appServers(320, [110, 200, 290], 300), [
        node("cache", "cache", 530, 90, "Cache", "", 20000),
        node("db", "db", 530, 200, "Database", "", 500),
        node("q", "queue", 462, 315, "Queue", "jobs wait here", 5000),
        node("w", "server", 592, 315, "Worker", "emails, photos", 150)
      ]),
      routes: fan(["u", "lb"], APPS, ["cache"], 0.7)
        .concat(fan(["u", "lb"], APPS, ["db"], 0.15))
        .concat(fan(["u", "lb"], APPS, ["q", "w"], 0.15, true)),
      story: "Slow jobs (emails, photo resizing, reports) go into a <b>queue</b>. The API replies “Done!” right away, and a <b>worker</b> picks up jobs in the background. Gold dots that go to the worker never come back: the user isn’t waiting for them.",
      breaks: "Users far away still wait: every image and video travels across the world from your servers.",
      gain: "If jobs pile up, add more workers. The queue just holds them safely until then.",
      warn: "A job can run <b>twice</b> (a retry after a timeout). Make jobs <b>idempotent</b>: running twice gives the same result, so nobody gets two emails. Jobs that keep failing go to a <b>dead-letter queue</b> for a human to check.",
      resources: [["Worker", "CPU for the heavy job"], ["Queue", "Small RAM and disk"], ["App servers", "Freed up: they reply fast"]],
      words: [["Async", "do it later, don’t make the user wait"], ["Producer / consumer", "who adds jobs / who does them"], ["Retry", "try again after a failure"], ["Tools", "RabbitMQ, Kafka, Amazon SQS"]],
      videos: [["Message queues explained", "system design", youtube("message queue explained system design")], ["Kafka in 100 seconds", "Fireship", youtube("Kafka in 100 seconds")]]
    },
    {
      title: "A <b>CDN</b> near every user",
      scale: "Users all over the world",
      traffic: 2000,
      nodes: [
        node("u", "users", 50, 230, "Users"),
        node("cdn", "cdn", 180, 80, "CDN", "images · video · JS", 100000),
        node("lb", "lb", 180, 250, "Load balancer", "", 10000)
      ].concat(appServers(330, [160, 250, 340], 400), [
        node("cache", "cache", 505, 110, "Cache", "", 20000),
        node("db", "db", 505, 220, "Database", "", 500),
        node("q", "queue", 462, 335, "Queue", "", 5000),
        node("w", "server", 592, 335, "Worker", "", 150)
      ]),
      routes: [{ path: ["u", "cdn"], weight: 0.6 }]
        .concat(fan(["u", "lb"], APPS, ["cache"], 0.28))
        .concat(fan(["u", "lb"], APPS, ["db"], 0.07))
        .concat(fan(["u", "lb"], APPS, ["q", "w"], 0.05, true)),
      story: "A <b>CDN</b> keeps copies of your images, videos, CSS and JS in servers in hundreds of cities. Each user gets files from the nearest one. In this picture, 60% of all requests never reach your servers at all.",
      breaks: "More users means more reads from the database. With enough traffic, the single database is the bottleneck again.",
      gain: "Pages load fast everywhere, and your own servers only handle real API work.",
      warn: "When you change a file, the old copy stays in the CDN. Use versioned names like <code>logo.v2.png</code> or <b>purge</b> the old file.",
      resources: [["CDN", "Network and disk, paid by the CDN company"], ["Your servers", "Far less network traffic"]],
      words: [["Edge server", "a CDN server near the user"], ["Origin", "your own server, the true source"], ["Static content", "files that are the same for everyone"], ["Tools", "Cloudflare, CloudFront, Akamai"]],
      videos: [["What is a CDN?", "ByteByteGo", youtube("ByteByteGo what is a CDN")], ["How does a CDN work?", "ByteByteGo", youtube("ByteByteGo how does CDN work")]]
    },
    {
      title: "Database <b>replicas</b>",
      scale: "Millions of users, mostly reading",
      traffic: 2400,
      nodes: [
        node("u", "users", 50, 230, "Users"),
        node("cdn", "cdn", 180, 80, "CDN", "", 100000),
        node("lb", "lb", 180, 250, "Load balancer", "", 10000)
      ].concat(appServers(320, [160, 250, 340], 400), [
        node("cache", "cache", 480, 90, "Cache", "", 20000),
        node("db", "db", 480, 240, "Primary DB", "all writes", 500),
        node("r1", "db", 595, 170, "Replica 1", "reads", 500),
        node("r2", "db", 595, 310, "Replica 2", "reads", 500)
      ]),
      routes: [{ path: ["u", "cdn"], weight: 0.6 }]
        .concat(fan(["u", "lb"], APPS, ["cache"], 0.25))
        .concat(fan(["u", "lb"], APPS, ["db"], 0.05))
        .concat(fan(["u", "lb"], APPS, ["r1"], 0.05))
        .concat(fan(["u", "lb"], APPS, ["r2"], 0.05)),
      extraEdges: [["db", "r1"], ["db", "r2"]],
      story: "Make <b>copies</b> of the database. Every <b>write</b> goes to the <b>primary</b>, which copies the change to the <b>replicas</b> (dashed lines). <b>Reads</b> are spread across the replicas. Queue and worker are still there; they’re hidden to keep the picture clean.",
      breaks: "Replicas help reads, not writes: every write still goes to one primary. And when the data is too big for one machine, copying it doesn’t help.",
      gain: "If the primary dies, a replica can be promoted to primary (<b>failover</b>).",
      warn: "<b>Replication lag:</b> a replica can be milliseconds to seconds behind. A user edits their profile, refreshes, and sees the old one. Fix: read a user’s own recent changes from the primary.",
      resources: [["Primary", "Disk writes, CPU"], ["Replicas", "RAM and disk for reads"], ["Network", "Copying changes between them"]],
      words: [["Primary / replica", "the one that writes / the copies that read"], ["Read replica", "a copy only used for reading"], ["Failover", "a replica takes over when the primary dies"]],
      videos: [["Database replication explained", "system design", youtube("database replication explained system design")], ["Database scaling strategies", "ByteByteGo", youtube("ByteByteGo database scaling strategies")]]
    },
    {
      title: "Split the data: <b>shards</b>",
      scale: "Huge data, lots of writes",
      traffic: 2800,
      nodes: [
        node("u", "users", 50, 230, "Users"),
        node("cdn", "cdn", 180, 80, "CDN", "", 100000),
        node("lb", "lb", 180, 250, "Load balancer", "", 10000)
      ].concat(appServers(320, [160, 250, 340], 400), [
        node("cache", "cache", 470, 80, "Cache", "", 20000),
        node("sa", "db", 595, 130, "Shard A", "users A–H", 400),
        node("sb", "db", 595, 230, "Shard B", "users I–Q", 400),
        node("sc", "db", 595, 330, "Shard C", "users R–Z", 400)
      ]),
      routes: [{ path: ["u", "cdn"], weight: 0.6 }]
        .concat(fan(["u", "lb"], APPS, ["cache"], 0.25))
        .concat(fan(["u", "lb"], APPS, ["sa"], 0.05))
        .concat(fan(["u", "lb"], APPS, ["sb"], 0.05))
        .concat(fan(["u", "lb"], APPS, ["sc"], 0.05)),
      story: "Split the data itself across machines. Users whose names start A–H live on shard A, and so on. Each <b>shard</b> holds only part of the data and takes only part of the writes. (Each shard usually has its own replicas too.)",
      breaks: "At this size, something fails every day, and you need to see it, block abuse and grow automatically.",
      gain: "Writes and storage can now grow by adding shards.",
      warn: "Pick the <b>shard key</b> carefully. A bad key makes one <b>hot shard</b> (say, one celebrity’s data). Queries that need data from many shards (joins) become hard. <b>Consistent hashing</b> helps move less data when you add a shard.",
      resources: [["Each shard", "Its own CPU, RAM and disk"], ["App servers", "Must know which shard to ask"]],
      words: [["Shard", "one piece of the split data"], ["Shard key", "the field that decides which shard (e.g. user ID)"], ["Hot spot", "one shard gets far more traffic"], ["Consistent hashing", "a smart way to map keys to shards"]],
      videos: [["Database sharding explained", "ByteByteGo", youtube("ByteByteGo database sharding")], ["Consistent hashing", "ByteByteGo", youtube("ByteByteGo consistent hashing")]]
    },
    {
      title: "Stay <b>alive</b>: limit, watch, scale",
      scale: "Real production at scale",
      traffic: 2800,
      nodes: [
        node("u", "users", 45, 240, "Users"),
        node("cdn", "cdn", 160, 80, "CDN", "", 100000),
        node("lim", "limit", 150, 250, "Limiter", "rate limit 1,000/s", 1000),
        node("lb", "lb", 265, 250, "Load balancer", "", 10000)
      ].concat(appServers(390, [160, 250, 340], 400), [
        node("mon", "monitor", 390, 55, "Monitoring", "metrics · logs · alerts"),
        node("cache", "cache", 550, 130, "Cache", "", 20000),
        node("db", "db", 550, 270, "Database", "", 500)
      ]),
      routes: [{ path: ["u", "cdn"], weight: 0.6 }]
        .concat(fan(["u", "lim", "lb"], APPS, ["cache"], 0.32))
        .concat(fan(["u", "lim", "lb"], APPS, ["db"], 0.08)),
      extraEdges: [["mon", "a1"], ["mon", "cache"]],
      story: "Big systems break at 3 a.m. Three tools keep them alive. A <b>rate limiter</b> gives each user a maximum number of requests; extra ones get “429 Too Many Requests” (red dots). <b>Monitoring</b> watches CPU, errors and speed and wakes someone up. <b>Autoscaling</b> adds app servers when they get busy and removes them at night.",
      breaks: "One huge app built by hundreds of engineers becomes slow to change and risky to deploy.",
      gain: "Push traffic past 2,500/s: the limiter turns red and drops extras, but everything behind it stays healthy.",
      warn: "You can’t fix what you can’t see. Add monitoring <b>before</b> you need it, not after the first outage.",
      resources: [["Rate limiter", "Tiny: a counter per user in Redis"], ["Monitoring", "Its own servers and storage"], ["Autoscaling", "Pay only for servers while busy"]],
      words: [["Rate limiting", "cap requests per user per minute"], ["429", "the “slow down” status code"], ["Metrics / logs / traces", "numbers / event records / one request’s full path"], ["Autoscaling", "add or remove servers automatically"]],
      videos: [["Rate limiting algorithms", "ByteByteGo", youtube("ByteByteGo rate limiting algorithms")], ["Logging, metrics and tracing", "ByteByteGo", youtube("ByteByteGo logging tracing metrics")]]
    },
    {
      title: "The big picture: <b>services</b>",
      scale: "Big company, many teams",
      traffic: 600,
      nodes: [
        node("u", "users", 50, 200, "Users"),
        node("gw", "lb", 180, 200, "API gateway", "one front door", 10000),
        node("s1", "server", 345, 110, "Users service", "", 400),
        node("s2", "server", 345, 200, "Orders service", "", 400),
        node("s3", "server", 345, 290, "Payments service", "", 400),
        node("d1", "db", 535, 110, "Users DB", "", 400),
        node("d2", "db", 535, 200, "Orders DB", "", 400),
        node("d3", "db", 535, 290, "Payments DB", "", 400)
      ],
      routes: [
        { path: ["u", "gw", "s1", "d1"], weight: 0.5 },
        { path: ["u", "gw", "s2", "d2"], weight: 0.35 },
        { path: ["u", "gw", "s3", "d3"], weight: 0.15 }
      ],
      extraEdges: [["s2", "s3"]],
      story: "When the team grows, split the one big app into <b>microservices</b> (Users, Orders, Payments), each with its own database, behind an <b>API gateway</b>. Each team can deploy without waiting for the others.",
      breaks: "Calls between services go over the network, and networks fail. When two machines can’t talk, you must choose.",
      gain: "<b>CAP theorem</b>, simply: during a network split, pick <b>Consistency</b> (everyone sees the same data, but some requests are refused) or <b>Availability</b> (always answer, but maybe old data). A bank picks consistency; a like-counter picks availability.",
      gainTitle: "The hard choice",
      warn: "Don’t start here. Most apps should stay as one app (a “monolith”) until the team really feels the pain. Microservices add a lot of network and debugging work.",
      resources: [["Each service", "Its own servers, scaled on its own"], ["Network", "Many more calls between machines"]],
      words: [["Microservice", "a small app that does one job"], ["API gateway", "the single entry point for all services"], ["Eventual consistency", "copies agree after a short delay"], ["CAP", "consistency, availability, partition tolerance"]],
      videos: [["What are microservices?", "ByteByteGo", youtube("ByteByteGo what are microservices")], ["CAP theorem simplified", "ByteByteGo", youtube("ByteByteGo CAP theorem simplified")]]
    }
  ];

  var PRACTICE = [
    ["URL shortener (like bit.ly)", youtube("ByteByteGo design a URL shortener")],
    ["Chat app (like WhatsApp)", youtube("system design chat application WhatsApp")],
    ["News feed (like Instagram)", youtube("system design Instagram news feed")],
    ["Video streaming (like Netflix)", youtube("system design Netflix video streaming")]
  ];

  // The only global this file creates. app.js reads it.
  window.SystemDesignCourse = { levels: LEVELS, practice: PRACTICE };
})();
