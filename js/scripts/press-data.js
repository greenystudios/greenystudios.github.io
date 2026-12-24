// Easiest way to change this: the editor, tools/_admin/Open admin.cmd
//
// Texts on the press pages. Facts about a game (genre, platform, features...) come from projects-data.js.
// Downloads are listed in assets/press/kits.json. After changing that file or adding screenshots,
// run: python tools/build_press_zips.py
//
// Dutch texts are in nl: { ... }, with the same fields.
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
    nl: {
        intro: 'Logo\'s, beeldmateriaal en feiten voor iedereen die over ons schrijft of video\'s maakt.',
        short: 'Greeny Studios is een indiestudio uit Nederland die speelse games maakt, en content over hoe ze ontstaan.',
        long: [
            'Greeny Studios is een indiestudio uit Nederland. De studio is ontstaan uit studieprojecten en gamejams, en maakt naast games ook tools voor makers.',
            'De studio werkt aan Project Parasite, een omgekeerde horrorgame waarin jij het wezen bent dat uit het lab is ontsnapt. Hoe dat gaat, laat de studio zien in video\'s op YouTube en aan de community op Discord.',
        ],
        facts: [
            ['Gevestigd in', 'Nederland'],
            ['Maakt', 'Games, video\'s en tools voor makers'],
            ['Werkt nu aan', '<a href="project-parasite.html">Project Parasite</a>'],
            ['Mascotte', 'Greeny'],
            ['Website', '<a href="https://greenystudios.github.io/">greenystudios.github.io</a>'],
        ],
    },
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
        nl: {
            intro: 'Alles wat je nodig hebt om over Project Parasite te schrijven of er een video over te maken.',
            short: 'Project Parasite is een omgekeerde horrorgame waarin je een parasiet speelt die gastheren infecteert om uit een topgeheim overheidscomplex te ontsnappen.',
            long: [
                'In een topgeheim overheidscomplex gaan experimenten op levende wezens mis als de beveiliging door een stroomstoring uitvalt. Een van de proefdieren, een genetisch gemodificeerde haakworm, ontsnapt voordat alles weer op slot gaat. Die parasiet ben jij.',
                'Neem bezit van personeel en proefdieren om zwaarbeveiligde gebieden te bereiken, de verdediging uit te schakelen en je vijanden te slim af te zijn. Elke confrontatie combineert sluipen, vechten en puzzelen.',
            ],
            releaseDate: 'Nog niet bekend',
            price: 'Nog niet bekend',
            credits: [
                ['Greeny', 'Programmering en ontwerp'],
            ],
        },
    },
};
