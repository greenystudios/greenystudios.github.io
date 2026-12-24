// Easiest way to change this: the editor, tools/_admin/Open admin.cmd
//
// Projects with "hidden: true" are left out of the whole site, including their own page.
//
// After changing this file, run: node tools/build-pages.mjs   (it makes each project's own page and the sitemap)
//
// Dutch: every item with texts can have an nl: { ... } with the same fields in Dutch. What is not in there shows in
// English. The Dutch project text is in assets/content/nl/projects.
//
// Optional fields:
//   featured: true    the big spotlight at the top of the homepage (the first one found is used)
//   tagline           short line under the title
//   playLabel         text on the itch.io button
//   videoLabel        text on the spotlight's video button
//   features          [{ title, text }], shown as "Key features"
//   joinImage         { image, alt }: transparent picture in the Discord box, see tools/render_parasite_hug.py
//   spotlightView     { position, size } of the banner in the spotlight on wide screens, to keep the subject
//                     clear of the text
//   gameplay          { video, poster }: a short clip without sound that loops at the top of the project page. The devlog
//                     then becomes a button. video: .mp4 or .webm, 16:9, about 10-15 seconds and 3 MB at most, poster: its
//                     first frame as .webp. Put both in assets/images/SLUG by hand, the editor can't upload videos
//   logo              image shown instead of the title in the spotlight
//   screenshots       [{ image, original, alt }]: a light version for the site (max 1600 px wide, .webp, in
//                     assets/images/SLUG/screenshots/web) and the full one for the press kit (in .../screenshots).
//                     Run python tools/build_press_zips.py after adding some.
//   colors            [{ name, hex, use }], shown in the press kit. use: "button" also makes it the accent colour of the
//                     project page and the main button in the spotlight, "text" the small text on dark backgrounds
//                     there. Without use, the colour is only in the press kit
//   pressKit: true    makes press-SLUG.html, its texts are in press-data.js
const projectsData = [
    {
        title: "Greeny's Creator Toolkit",
        slug: "creator-toolkit",
        banner: "assets/images/creator-toolkit/banner.webp",
        blurb: "One Windows app for the whole creator workflow: write, edit, stream and see how your videos perform.",
        genre: "Desktop App for Creators",
        type: "Personal",
        tags: ["App", "Programmer"],
        dataTags: "App Programmer",
        date: "2026-08-14",
        status: "Ongoing",
        duration: "Aug 2026 - Present",
        engineLabel: "Framework",
        engine: ".NET 8 (WPF)",
        language: "C#, JavaScript",
        teamSize: "1",
        role: "Programmer, Designer",
        platform: "PC (Windows)",
        youtubeId: "",
        githubLink: "",
        itchLink: "",
        gddLink: "",
        discordLink: "https://discord.gg/ePzPrk7P5m",
        techIcons: ["c-sharp.png", "html.svg"],
        nl: {
            blurb: "Eén Windows-app voor alles wat je als maker doet: schrijven, monteren, streamen en zien hoe je video's presteren.",
            genre: "Desktop-app voor makers",
            duration: "aug 2026 - heden",
            role: "Programmeur, ontwerper"
        }
    },
    {
        title: "Phobophobia",
        slug: "phobophobia",
        hidden: true,
        banner: "assets/images/phobophobia/banner.webp",
        blurb: "A story-driven puzzle game about conquering fears and helping others in a new town.",
        genre: "Puzzle Adventure",
        type: "University",
        tags: ["2D", "Artist", "GameMaker", "Programmer"],
        dataTags: "2D Artist GameMaker Programmer",
        date: "2024-01-01",
        status: "Completed",
        duration: "Jan 2024 - Jun 2024",
        engine: "GameMaker",
        language: "GML",
        teamSize: "4",
        role: "Programmer, Artist",
        platform: "PC (Windows)",
        youtubeId: "",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io",
        gddLink: "",
        techIcons: ["gamemaker.png"]
    },
    {
        title: "Revenge of the Renter",
        slug: "revenge-of-the-renter",
        hidden: true,
        banner: "assets/images/revenge-of-the-renter/banner.webp",
        blurb: "A stealth-puzzle game about holding your slumlord accountable and saving energy.",
        genre: "Stealth Puzzle",
        type: "University",
        tags: ["3D", "Artist", "Programmer", "Unity"],
        dataTags: "3D Artist Programmer Unity",
        date: "2024-02-01",
        status: "Completed",
        duration: "Jan 2024 - Jun 2024",
        engine: "Unity",
        language: "C#",
        teamSize: "3",
        role: "Programmer",
        platform: "PC (Windows)",
        youtubeId: "",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io",
        gddLink: "",
        techIcons: ["unity.svg", "c-sharp.png"]
    },
    {
        title: "Mech Mates",
        slug: "mechmates",
        hidden: true,
        banner: "assets/images/mechmates/banner.webp",
        blurb: "A local co-op arcade shooter where you and a friend blast as many aliens as possible.",
        genre: "Co-op Arcade Shooter",
        type: "GameJam",
        tags: ["3D", "Programmer", "Unity"],
        dataTags: "3D Programmer Unity",
        date: "2024-03-01",
        status: "Completed",
        duration: "Jan 2024",
        engine: "Unity",
        language: "C#",
        teamSize: "5",
        role: "Programmer",
        platform: "PC (Windows)",
        youtubeId: "",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io/mechmates",
        gddLink: "",
        techIcons: ["unity.svg", "c-sharp.png"]
    },
    {
        title: "The News",
        slug: "the-news",
        hidden: true,
        banner: "assets/images/the-news/banner.webp",
        blurb: "A VR game about managing a chaotic news broadcast 30 years in the future.",
        genre: "VR Simulation",
        type: "University",
        tags: ["3D", "Artist", "Programmer", "Unity", "VR"],
        dataTags: "3D Artist Programmer Unity VR",
        date: "2024-04-01",
        status: "Completed",
        duration: "Jan 2024 - Jun 2024",
        engine: "Unity",
        language: "C#",
        teamSize: "4",
        role: "Programmer",
        platform: "VR",
        youtubeId: "",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io/the-news",
        gddLink: "",
        techIcons: ["unity.svg", "c-sharp.png"]
    },
    {
        title: "Levelling & Skill Tree",
        slug: "skill-tree",
        hidden: true,
        banner: "assets/images/skill-tree/banner.webp",
        blurb: "A scalable levelling system and skill tree implemented with game-design patterns.",
        genre: "System Architecture",
        type: "University",
        tags: ["3D", "Programmer", "Unity"],
        dataTags: "3D Programmer Unity",
        date: "2024-05-01",
        status: "Completed",
        duration: "Jan 2024 - Jun 2024",
        engine: "Unity",
        language: "C#",
        teamSize: "1",
        role: "Programmer",
        platform: "PC (Windows)",
        youtubeId: "",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io",
        gddLink: "",
        techIcons: ["unity.svg", "c-sharp.png"]
    },
    {
        title: "Noorderpoort Escape",
        slug: "noorderpoort",
        hidden: true,
        banner: "assets/images/noorderpoort/banner.webp",
        blurb: "A VR escape-room experience about digital citizenship for a real-world client.",
        genre: "VR Educational Experience",
        type: "Client",
        tags: ["3D", "Artist", "GameDesigner", "Programmer", "Unity", "VR"],
        dataTags: "3D Artist GameDesigner Programmer Unity VR",
        date: "2025-01-01",
        status: "Completed",
        duration: "Aug 2024 - Jan 2025",
        engine: "Unity",
        language: "C#",
        teamSize: "5",
        role: "Programmer, Designer",
        platform: "VR",
        youtubeId: "",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io",
        gddLink: "",
        techIcons: ["unity.svg", "c-sharp.png"]
    },
    {
        title: "Project Parasite",
        slug: "project-parasite",
        banner: "assets/images/project-parasite/key-art.webp",
        spotlightView: { position: "0% 58%", size: "128% auto" },
        logo: "assets/images/project-parasite/logo.webp",
        featured: true,
        pressKit: true,
        tagline: "Escape. Infect. Adapt.",
        playLabel: "Play the demo",
        videoLabel: "Watch the devlog",
        joinImage: { image: "assets/images/project-parasite/greeny-hug.webp", alt: "Greeny hugging the parasite", nl: { alt: "Greeny knuffelt de parasiet" } },
        features: [
            { title: "Take over living hosts", text: "Possess staff and lab creatures, and use them to reach places a parasite can't.", nl: { title: "Neem levende gastheren over", text: "Neem bezit van personeel en labdieren en kom op plekken waar een parasiet niet bij kan." } },
            { title: "Stealth, combat and puzzles", text: "Every encounter mixes them, so think before you strike.", nl: { title: "Sluipen, vechten en puzzelen", text: "Elke confrontatie combineert ze alle drie, dus denk na voordat je toeslaat." } },
            { title: "Break your way through", text: "Destroy vents and shatter incubation pods to open up new paths.", nl: { title: "Breek je een weg", text: "Sloop ventilatieroosters en sla broedcapsules stuk om nieuwe routes te openen." } },
            { title: "Stay out of sight", text: "Security cameras sweep the facility. Get caught and guards head for the spot where you were last seen.", nl: { title: "Blijf uit het zicht", text: "Beveiligingscamera's houden het complex in de gaten. Word je betrapt, dan gaan bewakers af op de plek waar je het laatst bent gezien." } }
        ],
        screenshots: [
            { image: "assets/images/project-parasite/screenshots/web/01-spawn.webp", original: "assets/images/project-parasite/screenshots/01-spawn.png", alt: "The parasite escapes from the incubation room", nl: { alt: "De parasiet ontsnapt uit de broedkamer" } },
            { image: "assets/images/project-parasite/screenshots/web/02-multi-wield.webp", original: "assets/images/project-parasite/screenshots/02-multi-wield.png", alt: "Fighting with several weapons at once", nl: { alt: "Vechten met meerdere wapens tegelijk" } },
            { image: "assets/images/project-parasite/screenshots/web/03-ceiling-mutant.webp", original: "assets/images/project-parasite/screenshots/03-ceiling-mutant.png", alt: "A mutated host on the ceiling", nl: { alt: "Een gemuteerde gastheer aan het plafond" } },
            { image: "assets/images/project-parasite/screenshots/web/04-level-one.webp", original: "assets/images/project-parasite/screenshots/04-level-one.png", alt: "The first level", nl: { alt: "Het eerste level" } },
            { image: "assets/images/project-parasite/screenshots/web/05-interact.webp", original: "assets/images/project-parasite/screenshots/05-interact.png", alt: "Using a host to grab things", nl: { alt: "Dingen vastpakken met een gastheer" } },
            { image: "assets/images/project-parasite/screenshots/web/06-eating.webp", original: "assets/images/project-parasite/screenshots/06-eating.png", alt: "Feeding on a host, up close", nl: { alt: "Een gastheer verslinden, van dichtbij" } }
        ],
        colors: [
            { name: "Blood red", hex: "#c21a1a", use: "button", nl: { name: "Bloedrood" } },
            { name: "Parasite", hex: "#c6c99f", use: "text", nl: { name: "Parasiet" } },
            { name: "Incubation amber", hex: "#f0a04b", nl: { name: "Broedkamer-amber" } },
            { name: "Facility black", hex: "#0b1016", nl: { name: "Complexzwart" } }
        ],
        blurb: "A reverse-horror game where you play as a parasite that infects defenceless hosts in a top-secret government facility.",
        genre: "Reverse Horror",
        type: "Personal",
        tags: ["3D", "Artist", "GameDesigner", "Programmer", "Unity"],
        dataTags: "3D Artist GameDesigner Programmer Unity",
        date: "2026-01-01",
        status: "Ongoing",
        duration: "Aug 2024 - Present",
        engine: "Unity",
        language: "C#",
        teamSize: "1",
        role: "Programmer, Designer",
        platform: "PC (Windows)",
        youtubeId: "_YRjZhuRAcs",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io/project-parasite",
        gddLink: "assets/images/project-parasite/Project-Parasite_GDD.pdf",
        discordLink: "https://discord.gg/ePzPrk7P5m",
        techIcons: ["unity.svg", "c-sharp.png", "blender.png", "photoshop.png", "artstation.svg"],
        nl: {
            tagline: "Ontsnap. Infecteer. Pas je aan.",
            playLabel: "Speel de demo",
            videoLabel: "Bekijk de devlog",
            blurb: "Een omgekeerde horrorgame waarin je als parasiet weerloze gastheren infecteert in een topgeheim overheidscomplex.",
            genre: "Omgekeerde horror",
            duration: "aug 2024 - heden",
            role: "Programmeur, ontwerper"
        }
    },
    {
        title: "(Dis)Obey Me",
        slug: "disobey-me",
        hidden: true,
        banner: "assets/images/disobey-me/banner.webp",
        blurb: "A puzzle game about defying your creator's orders.",
        genre: "Puzzle Game",
        type: "GameJam",
        tags: ["3D", "Artist", "GameDesigner", "Programmer", "Unity"],
        dataTags: "3D Artist GameDesigner Programmer Unity",
        date: "2025-07-30",
        status: "Completed",
        duration: "30 July 2025 - 3 Aug 2025",
        engine: "Unity",
        language: "C#",
        teamSize: "6",
        role: "Programmer",
        platform: "PC (Windows)",
        youtubeId: "",
        githubLink: "",
        itchLink: "https://greenygamedev.itch.io/obey-me",
        gddLink: "",
        techIcons: ["unity.svg", "c-sharp.png"]
    }
];

// Sort newest to oldest using localeCompare for robust date string comparison
export const projects = projectsData.filter(p => !p.hidden).sort((a, b) => b.date.localeCompare(a.date));

export const featuredProject = projects.find(p => p.featured);
export const projectUrl = p => `${p.slug}.html`;
/** The colour with this use ("button" or "text"), if the project has one. */
export const projectColor = (p, use) => p.colors?.find(color => color.use === use)?.hex;
export const statusLabel = p => p.status === 'Ongoing' ? 'In development' : p.status;
