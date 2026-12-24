// Easiest way to change this: the editor, tools/_admin/Open admin.cmd
//
// Texts on the press pages. Facts about a game (genre, platform, features...) come from projects-data.js.
// Downloads are listed in assets/press/kits.json. After changing that file or adding screenshots,
// run: python tools/build_press_zips.py
//
// Add a game: set pressKit: true in projects-data.js, add its texts here and its files in kits.json,
// then run: node tools/build-pages.mjs
export const EMAIL = 'contact.greenydev@gmail.com';

export const studio = {
    title: 'Greeny Studios',
    intro: 'Logos, artwork and facts for anyone writing or making videos about us.',
    short: 'Greeny Studios is an indie studio from the Netherlands that makes playful games, and content about how they get made.',
    long: [
        'Greeny Studios is an indie studio from the Netherlands. It grew out of university projects and game jams, and builds games as well as tools for creators.',
        'The studio is working on Project Parasite, a reverse-horror game in which you are the thing that escaped from the lab. It shares its process in videos on YouTube and with its community on Discord.',
    ],
    facts: [
        ['Based in', 'The Netherlands'],
        ['Makes', 'Games, videos and creator tools'],
        ['Now working on', '<a href="project-parasite.html">Project Parasite</a>'],
        ['Mascot', 'Greeny'],
        ['Website', '<a href="https://greenystudios.github.io/">greenystudios.github.io</a>'],
    ],
    channels: [
        ['itch.io', 'https://greenygamedev.itch.io/'],
        ['YouTube', 'https://www.youtube.com/@GreenyGameDev'],
        ['Discord', 'https://discord.gg/ePzPrk7P5m'],
        ['Instagram', 'https://www.instagram.com/greenygamedev/'],
    ],
};

export const games = {
    'project-parasite': {
        intro: 'Everything you need to write or make a video about Project Parasite.',
        short: 'Project Parasite is a reverse-horror game in which you play a parasite that infects hosts to escape a top-secret government facility.',
        long: [
            'In a top-secret government facility, experiments on living creatures go wrong when a power outage disrupts containment. One of the test subjects, a genetically modified hookworm parasite, escapes before the lockdown is restored. That parasite is you.',
            'Possess staff and experimental creatures to reach high-security areas, disable defences and outwit your enemies. Every encounter mixes stealth, combat and puzzle-solving.',
        ],
        releaseDate: 'To be announced',
        price: 'To be announced',
        videoImage: 'assets/images/content/yt-_YRjZhuRAcs.jpg',
        credits: [['Greeny', 'Programming and design']],
    },
};
