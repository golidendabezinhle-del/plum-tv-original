import type { Title } from "./types";

export type MetadataOverride = Pick<
  Title,
  "title" | "description" | "release_year" | "genres" | "poster_url" | "backdrop_url"
> & { forcePoster?: boolean; forceDescription?: boolean };

const poster = (imdbId: string) => `https://images.metahub.space/poster/small/${imdbId}/img`;
const backdrop = (imdbId: string) => `https://images.metahub.space/background/medium/${imdbId}/img`;

export const METADATA_OVERRIDES: Record<string, MetadataOverride> = {
  "833bb771-be6f-40ea-9678-24b467147fa2": {
    title: "Karate Kid: Legends",
    release_year: 2025,
    description: "After kung fu prodigy Li Fong moves to New York, he prepares for a major karate competition with guidance from Mr. Han and Daniel LaRusso.",
    genres: ["Action", "Drama", "Family", "Martial Arts"],
    poster_url: poster("tt1674782"),
    backdrop_url: backdrop("tt1674782"),
    forcePoster: true,
  },
  "af84c44a-f103-40c3-acdd-d24195d3ddd9": {
    title: "The Social Reckoning", release_year: 2026,
    description: "A young Facebook engineer and a Wall Street Journal reporter work together to expose the social network's closely guarded secrets.",
    genres: ["Biography", "Drama"], poster_url: poster("tt37510326"), backdrop_url: backdrop("tt37510326"),
  },
  "10f7f014-9093-4f18-a36a-7c504a1c91b5": {
    title: "Disclosure Day", release_year: 2026,
    description: "A global mystery unfolds around a revelation that may prove humanity is not alone.",
    genres: ["Action", "Mystery", "Science Fiction"], poster_url: poster("tt15047880"), backdrop_url: backdrop("tt15047880"),
  },
  "79a3169e-ea64-48ad-89bc-2d28225e7e30": {
    title: "Captain Marvel", release_year: 2019,
    description: "Carol Danvers becomes one of the universe's most powerful heroes when Earth is caught in the middle of a galactic war between two alien races.",
    genres: ["Action", "Adventure", "Science Fiction"], poster_url: poster("tt4154664"), backdrop_url: backdrop("tt4154664"),
  },
  "a3b1d4c8-30ab-49e9-a272-6ed52d897b68": {
    title: "Black Panther", release_year: 2018,
    description: "After his father's death, T'Challa returns to Wakanda to take the throne, but a powerful rival threatens his kingdom and the wider world.",
    genres: ["Action", "Adventure", "Science Fiction"], poster_url: poster("tt1825683"), backdrop_url: backdrop("tt1825683"),
  },
  "3b857f55-dcb5-49f3-9438-164d0017dc5f": {
    title: "Justice League", release_year: 2017,
    description: "Batman and Wonder Woman assemble a team of metahumans to face an ancient threat that endangers the Earth.",
    genres: ["Action", "Adventure", "Science Fiction"], poster_url: poster("tt0974015"), backdrop_url: backdrop("tt0974015"),
  },
  "c1bab644-1a5a-4737-b38b-e4b18dd2f713": {
    title: "Batman v Superman: Dawn of Justice", release_year: 2016,
    description: "Fearing the unchecked power of a super hero, Batman confronts Superman while a new threat puts humanity in danger.",
    genres: ["Action", "Adventure", "Science Fiction"], poster_url: poster("tt2975590"), backdrop_url: backdrop("tt2975590"),
  },
  "489e7570-09d1-4a0a-957b-6bfb030a869d": {
    title: "Avengers: Age of Ultron", release_year: 2015,
    description: "When Tony Stark's peacekeeping programme goes wrong, the Avengers reunite to stop the artificial intelligence Ultron from destroying humanity.",
    genres: ["Action", "Adventure", "Science Fiction"], poster_url: poster("tt2395427"), backdrop_url: backdrop("tt2395427"),
  },
  "acb275a3-cbf0-4274-95c7-72d1665d7d41": {
    title: "Black Widow", release_year: 2021,
    description: "Natasha Romanoff confronts a dangerous conspiracy connected to her past and the relationships she left behind.",
    genres: ["Action", "Adventure", "Science Fiction"], poster_url: poster("tt3480822"), backdrop_url: backdrop("tt3480822"),
  },
  "4a2c8ce3-cceb-4ec3-a5b4-41b6bcbce9b3": {
    title: "Furious 7", release_year: 2015,
    description: "Dominic Toretto and his crew face a ruthless assassin seeking revenge while racing to protect a powerful tracking device.",
    genres: ["Action", "Thriller"], poster_url: poster("tt2820852"), backdrop_url: backdrop("tt2820852"),
  },
  "0bc15cbf-d86c-4fe0-879e-0eaa16db938d": {
    title: "xXx", release_year: 2002,
    description: "The government recruits extreme-sports athlete Xander Cage to infiltrate a dangerous criminal organisation.",
    genres: ["Action", "Adventure", "Thriller"], poster_url: poster("tt0295701"), backdrop_url: backdrop("tt0295701"),
  },
  "63019d99-9525-45e3-a9b6-b6079113e364": {
    title: "The Vault", release_year: 2021,
    description: "A gifted engineer joins a crew of thieves planning to break into the heavily guarded Bank of Spain vault during a major football final.",
    genres: ["Action", "Adventure", "Thriller"], poster_url: poster("tt9742794"), backdrop_url: backdrop("tt9742794"),
  },
  "bef36dd7-b86c-4865-b03d-4daccb08c340": {
    title: "Nuremberg", release_year: 2025,
    description: "An American army psychiatrist evaluates senior Nazi prisoners before the Nuremberg trials and becomes drawn into a psychological battle with Hermann Göring.",
    genres: ["Biography", "Drama", "History", "Thriller"], poster_url: poster("tt29567915"), backdrop_url: backdrop("tt29567915"),
  },
  "491160e2-f476-45a1-9d97-f6378d477231": {
    title: "The Avengers", release_year: 2012,
    description: "Earth's mightiest heroes unite to stop Loki and his alien army from enslaving humanity.",
    genres: ["Action", "Adventure", "Science Fiction"], poster_url: poster("tt0848228"), backdrop_url: backdrop("tt0848228"),
  },
  "730b83d2-54c9-479d-8dbc-e162b8ca8e17": {
    title: "Smurfs", release_year: 2025,
    description: "When Papa Smurf is kidnapped by evil wizards, Smurfette leads the Smurfs on a daring mission into the real world to rescue him.",
    genres: ["Animation", "Adventure", "Comedy", "Family"], poster_url: poster("tt18069420"), backdrop_url: backdrop("tt18069420"),
  },
  "d5a8ec4e-242b-4558-abf8-fc58776c0b7a": {
    title: "Putin", release_year: 2025,
    description: "A biographical drama portraying the contrasting public power and private fears of a formidable political figure.",
    genres: ["Biography", "Crime", "Drama"], poster_url: poster("tt20414834"), backdrop_url: backdrop("tt20414834"),
  },
  "cbacce04-39b6-49fe-b638-9b62f437493f": {
    title: "Street Fight", release_year: 2005,
    description: "This documentary follows Cory Booker's 2002 campaign to unseat longtime Newark mayor Sharpe James.",
    genres: ["Documentary"], poster_url: poster("tt0457496"), backdrop_url: backdrop("tt0457496"),
  },
  "dde75165-d155-4d47-a54c-051cdd12503b": {
    title: "Shell", release_year: 2025,
    description: "An actress accepts a rejuvenation treatment from a glamorous wellness company, but begins to suspect a sinister truth behind its missing patients.",
    genres: ["Comedy", "Horror", "Thriller"], poster_url: poster("tt12706836"), backdrop_url: backdrop("tt12706836"),
  },
  "2b4a8752-95bf-451f-ab65-21750f4b7bfc": {
    title: "Lilo & Stitch", release_year: 2025,
    description: "A lonely Hawaiian girl befriends a runaway alien, and together they help mend her fractured family.",
    genres: ["Action", "Adventure", "Comedy", "Family"], poster_url: poster("tt11655566"), backdrop_url: backdrop("tt11655566"),
  },
  "0bf3ed58-0277-43fc-95a2-d2d110d4e191": {
    title: "Bone Cold", release_year: 2023,
    description: "After a failed mission, an elite sniper team tries to escape a frozen forest while pursued by enemy soldiers and a mysterious creature.",
    genres: ["Action", "Horror", "Thriller"], poster_url: poster("tt9658288"), backdrop_url: backdrop("tt9658288"), forcePoster: true,
  },
  "077b53a2-8507-4fb7-b862-aa25b981c815": {
    title: "Spider-Man: Brand New Day", release_year: 2026,
    description: "A forgotten Peter Parker lives alone as a full-time Spider-Man until mounting pressure triggers a dangerous change and a powerful new enemy emerges.",
    genres: ["Action", "Adventure"], poster_url: null, backdrop_url: null, forceDescription: true,
  },
  "fcd599d7-580a-40e6-b862-de73884f5b8f": {
    title: "Utopia", release_year: 2024,
    description: "A soldier searching for his missing wife infiltrates a high-tech facility, only to discover a futuristic fantasy park where reality and illusion blur.",
    genres: ["Action", "Science Fiction", "Thriller"], poster_url: null, backdrop_url: null,
  },
  "cd3b7102-6db2-4343-a5aa-eff10523657a": {
    title: "Extraction", release_year: 2013,
    description: "A US Black Ops team is sent into a Chechen underground prison to retrieve a key intelligence asset, but the mission quickly goes wrong.",
    genres: ["Action", "Thriller"], poster_url: null, backdrop_url: null,
  },
  "cd9952bf-662d-43ae-9f8e-de9bf5a191fa": {
    title: "The Beast", release_year: 2026,
    description: "When unidentified hostiles launch a coup against the United States, the president must unlock the classified capabilities of the presidential limousine to save his injured agent and stop the attack.",
    genres: ["Action", "Drama", "Thriller"], poster_url: null, backdrop_url: null,
  },
  "63a3a852-2821-478d-a929-743a56eb05d8": {
    title: "Game of Thrones", release_year: 2011,
    description: "Noble families fight for control of the Iron Throne while ancient dangers gather beyond the borders of Westeros.",
    genres: ["Drama", "Fantasy", "Adventure"], poster_url: null, backdrop_url: null,
  },
  "41478095-dafe-4071-9fec-5ff9b55dad51": {
    title: "The Beekeeper", release_year: 2024,
    description: "A former operative launches a relentless campaign for vengeance after a friend is targeted by a powerful criminal network.",
    genres: ["Action", "Crime", "Thriller"], poster_url: null, backdrop_url: null, forceDescription: true,
  },
  "b09cf297-41a9-4a0c-aedf-95870bafd71a": {
    title: "Blood Legacy", release_year: 2024,
    description: "After years away from her family, Khanyisile returns to KwaZulu-Natal to take control of a powerful business empire and confront a bitter succession struggle.",
    genres: ["Drama"], poster_url: null, backdrop_url: null,
  },
  "b59c7ddd-1ef5-464e-bfd3-358c1e8df0bc": {
    title: "Mama Jack", release_year: 2005,
    description: "A fugitive disguises himself as a woman to evade capture, but complications grow when he falls in love with his employer.",
    genres: ["Comedy"], poster_url: null, backdrop_url: null,
  },
  "0feb6d8e-e424-4d35-8264-d3cc45376616": {
    title: "Blade: Trinity", release_year: 2004,
    description: "Blade, now hunted by the FBI, joins forces with the Nightstalkers to face his most dangerous enemy yet: Dracula.",
    genres: ["Action", "Horror", "Science Fiction"], poster_url: null, backdrop_url: null,
  },
  "c2dcb4fb-f8d1-424a-9b45-04c93c1b7ae7": {
    title: "Dear You", release_year: 2026,
    description: "A debt-ridden grandson travels to Thailand searching for the grandfather he believes abandoned his family, but uncovers a lifelong story of love and sacrifice through decades of letters and remittances.",
    genres: ["Drama", "Family"], poster_url: null, backdrop_url: null, forceDescription: true,
  },
  "a887a7c1-7de2-469a-928f-f2bbd75d3eda": {
    title: "Detective Conan: One-Eyed Flashback", release_year: 2025,
    description: "Detectives Conan and Kogoro Mouri are drawn into a mystery linked to the past of police inspector Kansuke Yamato.",
    genres: ["Animation", "Action", "Mystery"], poster_url: null, backdrop_url: null,
  },
  "46948314-61c6-4e5c-9d8a-0b7b0a8374b1": {
    title: "Fifty Shades Darker", release_year: 2017,
    description: "As Anastasia and Christian attempt to rebuild their relationship, jealousy and secrets from Christian's past threaten their future.",
    genres: ["Drama", "Mystery", "Romance"], poster_url: null, backdrop_url: null, forceDescription: true,
  },
  "37be18b1-79a3-4f54-b65d-c18c624e4213": {
    title: "Dasher", release_year: 2026,
    description: "A brave young doe escapes a traveling circus, follows her dream of reaching the North Pole, and helps Santa's sleigh before finding her place among his reindeer.",
    genres: ["Action", "Adventure", "Animation", "Fantasy"], poster_url: null, backdrop_url: null, forceDescription: true,
  },
  "c3c4bdc0-a4c6-42a5-9552-d40a46b27b00": {
    title: "Labor Day", release_year: 2020,
    description: "Five very different women find themselves in the same maternity ward as they prepare to give birth, sharing a day filled with unexpected connections, laughter and tears.",
    genres: ["Comedy"], poster_url: null, backdrop_url: null, forceDescription: true,
  },
  "a96c95ca-5011-4b20-87c1-f6bad77a48f4": {
    title: "Fifty Shades of Grey", release_year: 2015,
    description: "Literature student Anastasia Steele enters an intense and complicated relationship with wealthy businessman Christian Grey.",
    genres: ["Drama", "Romance", "Thriller"], poster_url: null, backdrop_url: null, forceDescription: true,
  },

  "1b3fbe17-73d5-4b38-b3da-f96139037455": {
    title: "Ne Zha 2", release_year: 2025,
    description: "After a great catastrophe, Ne Zha and Ao Bing survive as souls while their bodies face destruction. Their master seeks the mystical seven-coloured lotus to rebuild them, setting them on a dangerous path that will test their friendship and destiny.",
    genres: ["Animation","Action","Adventure"], poster_url: poster("tt34956443"), backdrop_url: backdrop("tt34956443"), forceDescription: true,
  },
  "12c916b5-7485-4b78-bf9e-e1066581dd71": {
    title: "Jurassic World: Rebirth", release_year: 2025,
    description: "Five years after Jurassic World: Dominion, an expedition travels to isolated equatorial regions to collect DNA from three enormous prehistoric creatures in pursuit of a medical breakthrough.",
    genres: ["Action","Adventure","Science Fiction"], poster_url: poster("tt31036941"), backdrop_url: backdrop("tt31036941"), forceDescription: true,
  },
  "d19b5c18-e62d-464c-b1cc-f1dbc7a0056c": {
    title: "A Minecraft Movie", release_year: 2025,
    description: "Four misfits are pulled through a mysterious portal into a strange cubic world powered by imagination. With help from an unexpected expert, they must master this world and find their way home.",
    genres: ["Action","Adventure","Comedy"], poster_url: poster("tt3566834"), backdrop_url: backdrop("tt3566834"), forceDescription: true,
  },
  "249865bd-bb9e-4922-acf8-518068c5e638": {
    title: "Mission: Impossible - The Final Reckoning", release_year: 2025,
    description: "Ethan Hunt and the IMF pursue the Entity, a powerful artificial intelligence that has infiltrated global intelligence systems. With governments closing in and an old adversary returning, Hunt races to prevent a catastrophe that could reshape the world.",
    genres: ["Action","Adventure","Thriller"], poster_url: poster("tt9603208"), backdrop_url: backdrop("tt9603208"), forceDescription: true,
  },
  "c068a5d1-833f-438e-9dac-92546465e8a7": {
    title: "Zootopia 2", release_year: 2025,
    description: "Brave rabbit police officer Judy Hopps and her friend Nick Wilde team up again to crack a new case, the most perilous and intricate of their careers.",
    genres: ["Animation","Adventure","Comedy"], poster_url: poster("tt26443597"), backdrop_url: backdrop("tt26443597"), forceDescription: true,
  },
  "f36c1ff1-a836-4e69-b6c1-ada2052cabcc": {
    title: "Avatar: Fire and Ash", release_year: 2025,
    description: "Jake and Neytiri's family continues to deal with grief as they encounter the Ash People, a fierce Na'vi clan led by Varang. Conflict spreads across Pandora and challenges what the family believes about the world around them.",
    genres: ["Action","Adventure","Drama"], poster_url: poster("tt1757678"), backdrop_url: backdrop("tt1757678"), forceDescription: true,
  },
  "ff7e382b-d93f-4c2a-8ecf-21bba2d5a45c": {
    title: "Black Bag", release_year: 2025,
    description: "When intelligence agent Kathryn Woodhouse is suspected of betraying her country, her husband George, also a legendary agent, faces an impossible choice between loyalty to his marriage and loyalty to his nation.",
    genres: ["Drama","Mystery","Thriller"], poster_url: poster("tt30988739"), backdrop_url: backdrop("tt30988739"), forceDescription: true,
  },
  "7c87951c-0292-4a6c-bf60-8b78acfdf08d": {
    title: "The Fantastic Four: First Steps", release_year: 2025,
    description: "The Fantastic Four balance their responsibilities as heroes with the bonds of family while defending Earth from Galactus, a ravenous cosmic force, and his mysterious herald, the Silver Surfer.",
    genres: ["Action","Adventure","Science Fiction"], poster_url: poster("tt10676052"), backdrop_url: backdrop("tt10676052"), forceDescription: true,
  },
  "0a73521d-00df-4cec-b5cb-fa03759a8ec3": {
    title: "Wicked", release_year: 2024,
    description: "At Shiz University in the Land of Oz, the misunderstood Elphaba and popular Galinda form an unlikely friendship. Their encounter with the Wonderful Wizard of Oz sends them toward very different destinies.",
    genres: ["Fantasy","Musical","Romance"], poster_url: poster("tt1262426"), backdrop_url: backdrop("tt1262426"), forceDescription: true,
  },
  "bd2bc574-b718-4202-8151-1b46e59b27c4": {
    title: "Despicable Me 4", release_year: 2024,
    description: "Gru and Lucy welcome a new son, Gru Jr., whose favourite activity is tormenting his father. When a dangerous new enemy threatens the family, the Gru household must go on the run.",
    genres: ["Animation","Adventure","Comedy"], poster_url: poster("tt7510222"), backdrop_url: backdrop("tt7510222"), forceDescription: true,
  },
  "58343bb6-0465-4c94-a385-94d2ce95e291": {
    title: "Inside Out 2", release_year: 2024,
    description: "As Riley enters her teenage years, a new wave of complicated emotions arrives at headquarters. Joy, Sadness and the familiar emotions must make room for new arrivals while Riley faces the challenges of growing up.",
    genres: ["Animation","Adventure","Comedy"], poster_url: poster("tt22022452"), backdrop_url: backdrop("tt22022452"), forceDescription: true,
  },
  "56808f5b-251b-4a0a-a07d-e647b5aad48f": {
    title: "Godzilla x Kong: The New Empire", release_year: 2024,
    description: "Godzilla and Kong face a colossal threat hidden deep within the planet. As humans uncover the origins of the Titans and their connection to Skull Island, the two ancient rivals must confront a danger that could threaten every living thing.",
    genres: ["Action","Adventure","Fantasy"], poster_url: poster("tt14539740"), backdrop_url: backdrop("tt14539740"), forceDescription: true,
  },
  "5c0a5dbe-0170-442a-8852-9a1f48ec2acf": {
    title: "Gladiator II", release_year: 2024,
    description: "Years after the fall of Maximus, Lucius is forced into the Colosseum when his home is conquered by Rome's tyrannical emperors. He must draw on his past and fight for the future of the Roman people.",
    genres: ["Action","Adventure","Drama"], poster_url: poster("tt9218128"), backdrop_url: backdrop("tt9218128"), forceDescription: true,
  },
  "2825a38e-175d-46a5-85b8-c64be9e73862": {
    title: "Tsotsi", release_year: 2005,
    description: "Over six violent days in Johannesburg, a young gang leader steals a car and discovers a baby in the back seat. Forced to confront the consequences of his actions, he begins an unexpected journey toward responsibility and redemption.",
    genres: ["Crime","Drama"], poster_url: poster("tt0468565"), backdrop_url: backdrop("tt0468565"), forceDescription: true,
  },
  "e294d17b-24e7-4837-89f0-387429fbe93a": {
    title: "Silverton Siege", release_year: 2022,
    description: "After a failed sabotage mission against the apartheid government, three young freedom fighters take refuge in a Silverton bank and hold its customers hostage while demanding Nelson Mandela's release.",
    genres: ["Action","Crime","Drama"], poster_url: poster("tt18563148"), backdrop_url: backdrop("tt18563148"), forceDescription: true,
  },
  "d42da5c5-96d9-44d6-81da-a47825f37374": {
    title: "Heart of the Hunter", release_year: 2024,
    description: "A retired assassin living quietly in South Africa is drawn back into danger when a close friend uncovers a conspiracy at the heart of the government. He must use his old skills to protect those he cares about.",
    genres: ["Action","Thriller"], poster_url: poster("tt28943278"), backdrop_url: backdrop("tt28943278"), forceDescription: true,
  },
  "5d97e50f-81b1-4eb0-a881-2b2799b9bced": {
    title: "I Am All Girls", release_year: 2021,
    description: "A special crimes investigator forms an unlikely alliance with a serial killer to expose and dismantle a powerful child-trafficking network operating across borders.",
    genres: ["Crime","Drama","Mystery"], poster_url: poster("tt9013182"), backdrop_url: backdrop("tt9013182"), forceDescription: true,
  },
  "b556bfb0-06ce-498b-b5d7-b3f4c1251e57": {
    title: "iNumber Number: Jozi Gold", release_year: 2023,
    description: "An undercover police officer is assigned to investigate a historic gold heist in Johannesburg. As he moves deeper into the case, he is forced to choose between his conscience and the law.",
    genres: ["Action","Adventure","Crime"], poster_url: poster("tt27728519"), backdrop_url: backdrop("tt27728519"), forceDescription: true,
  },
  "bb9de0e8-5ed0-4bd4-8392-ce1d54662c6e": {
    title: "The Queenstown Kings", release_year: 2023,
    description: "A talented young footballer from rural Queenstown faces the return of his estranged, washed-up professional-player father. He must decide whether to follow his own dreams or put his team and community first.",
    genres: ["Drama","Sport"], poster_url: poster("tt21448346"), backdrop_url: backdrop("tt21448346"), forceDescription: true,
  },
  "69f59f67-1094-42bf-941c-bdbd4c88ae83": {
    title: "Five Fingers for Marseilles", release_year: 2017,
    description: "Twenty years after fleeing his rural South African home, former freedom fighter Tau returns to Marseilles seeking peace. But a new gang threatens the town, forcing him to reunite with the remaining Five Fingers and defend the community they once fought to protect.",
    genres: ["Western","Drama","Thriller"], poster_url: poster("tt2396489"), backdrop_url: backdrop("tt2396489"), forceDescription: true,
  },
  "24b75690-379b-434b-baf4-4dbaa3f37de6": {
    title: "Sinners", release_year: 2025,
    description: "Twin brothers return to their hometown hoping to leave their troubled past behind and begin again. They soon discover that a far greater evil is waiting for them.",
    genres: ["Horror","Thriller"], poster_url: "https://www.sinnersmovie.com/toolkit/media/official_art/SNNRS_VERT_Illustration_2764x4096_DOM.jpg", backdrop_url: "https://www.sinnersmovie.com/toolkit/media/official_art/SNNRS_VERT_Illustration_2764x4096_DOM.jpg", forceDescription: true,
  },
  "fd215929-9a65-4837-bc89-80761830919a": {
    title: "Mr. & Mrs. Smith", release_year: 2005,
    description: "A married couple discovers that each has been secretly working as a professional assassin. Their marriage takes a dangerous turn when both receive assignments to eliminate the other.",
    genres: ["Action","Comedy","Crime"], poster_url: poster("tt0356910"), backdrop_url: backdrop("tt0356910"), forceDescription: true,
  },
  "0d103d1d-ea8b-4f8d-8db9-52fce78adb92": {
    title: "Top Gun: Maverick", release_year: 2022,
    description: "After decades of service, Pete 'Maverick' Mitchell returns to train a group of elite young pilots for a dangerous mission. He must confront his past while preparing them for a challenge few could survive.",
    genres: ["Action","Drama"], poster_url: poster("tt1745960"), backdrop_url: backdrop("tt1745960"), forceDescription: true,
  },
  "4399cf34-7d2b-482f-80fa-8f2aa5e588ad": {
    title: "Dune: Part Two", release_year: 2024,
    description: "Paul Atreides joins forces with Chani and the Fremen while pursuing revenge against the conspirators who destroyed his family. As war threatens the universe, he faces a choice between love and the fate of humanity.",
    genres: ["Action","Adventure","Drama"], poster_url: poster("tt15239678"), backdrop_url: backdrop("tt15239678"), forceDescription: true,
  },
  "d7e86998-cea0-48f7-a7b2-289a925287e4": {
    title: "The Suicide Squad", release_year: 2021,
    description: "A secret government task force sends a team of dangerous supervillains to the remote island of Corto Maltese. Their mission is to destroy a secret facility, with survival far from guaranteed.",
    genres: ["Action","Adventure","Comedy"], poster_url: poster("tt6334354"), backdrop_url: backdrop("tt6334354"), forceDescription: true,
  },
  "f8467c91-04eb-42ef-bba3-e29a5557a318": {
    title: "Obsession", release_year: 2026,
    description: "A hopeless romantic makes a wish to win his crush's heart using a mysterious tree. When the wish comes true, he discovers that getting exactly what he wanted may carry a sinister and terrifying price.",
    genres: ["Horror","Thriller"], poster_url: poster("tt37287335"), backdrop_url: backdrop("tt37287335"), forceDescription: true,
  },
  "c0aea9b7-6bc9-4a27-a5f0-556fa3d0130a": {
    title: "Black Panther: Wakanda Forever", release_year: 2022,
    description: "As Wakanda mourns King T'Challa, its people struggle to protect their nation from powerful outside forces and a new threat emerging from beneath the ocean.",
    genres: ["Action","Adventure","Drama"], poster_url: poster("tt9114286"), backdrop_url: backdrop("tt9114286"), forceDescription: true,
  },
  "92daf5ee-17bd-4c19-93f7-057b8be279a7": {
    title: "Furiosa: A Mad Max Saga", release_year: 2024,
    description: "Kidnapped from the Green Place of Many Mothers, young Furiosa is caught between warlords Dementus and Immortan Joe. She endures a brutal journey across the Wasteland while searching for a way home.",
    genres: ["Action","Adventure","Science Fiction"], poster_url: poster("tt12037194"), backdrop_url: backdrop("tt12037194"), forceDescription: true,
  },
  "dac1d6e2-12ef-4c23-a119-6b780bfca2a1": {
    title: "Wonder Woman", release_year: 2017,
    description: "Diana, an Amazonian warrior raised on a hidden island, leaves home after a pilot crashes nearby and tells of a devastating war. She discovers her powers and her destiny while fighting to protect the world.",
    genres: ["Action","Adventure","Fantasy"], poster_url: poster("tt0451279"), backdrop_url: backdrop("tt0451279"), forceDescription: true,
  },
  "379ec8d4-8aff-42a5-9966-21a1dd6e878e": {
    title: "Barbarian", release_year: 2022,
    description: "A woman arrives at a rental home only to discover it has been double-booked. As she investigates the strange house and its hidden spaces, she learns that the property holds a terrifying secret.",
    genres: ["Horror","Mystery","Thriller"], poster_url: poster("tt15791034"), backdrop_url: backdrop("tt15791034"), forceDescription: true,
  },
  "5ef6185f-81ae-41e0-9e65-b5808ca2cbb1": {
    title: "The Matrix Resurrections", release_year: 2021,
    description: "Thomas Anderson lives an ordinary life as a game developer, but troubling memories suggest his reality is not what it seems. When he follows the white rabbit again, he is drawn back into the Matrix.",
    genres: ["Action","Science Fiction"], poster_url: poster("tt10838180"), backdrop_url: backdrop("tt10838180"), forceDescription: true,
  },
  "38b84810-822f-42a2-b07d-6352f0ac2420": {
    title: "Black Adam", release_year: 2022,
    description: "Nearly five thousand years after receiving the powers of ancient Egyptian gods, Black Adam is freed from his earthly prison. His brutal sense of justice puts him on a collision course with heroes determined to stop him.",
    genres: ["Action","Adventure","Fantasy"], poster_url: poster("tt6443346"), backdrop_url: backdrop("tt6443346"), forceDescription: true,
  },
  "6ae17314-ea77-4486-899d-944f9755a917": {
    title: "Anora", release_year: 2024,
    description: "Anora, a young Brooklyn sex worker, impulsively marries the son of a wealthy Russian oligarch. When his family learns of the marriage, they travel to New York determined to have it annulled.",
    genres: ["Comedy","Drama","Romance"], poster_url: poster("tt28607951"), backdrop_url: backdrop("tt28607951"), forceDescription: true,
  },
};

export function applyMetadataOverride(title: Title): Title {
  const override = METADATA_OVERRIDES[title.id];
  if (!override) return title;
  const isPlaceholder = !!override.forceDescription || !title.description.trim() || /^watch .+ on plum tv\.?$/i.test(title.description.trim());
  return {
    ...title,
    title: override.title || title.title,
    description: isPlaceholder ? override.description : title.description,
    release_year: title.release_year ?? override.release_year,
    genres: [...new Set([...(title.genres ?? []), ...override.genres])],
    poster_url: override.forcePoster || !title.poster_url?.trim() ? override.poster_url : title.poster_url,
    backdrop_url: override.forcePoster || !title.backdrop_url?.trim() ? override.backdrop_url : title.backdrop_url,
  };
}

export function applyMetadataOverrides(titles: Title[]): Title[] {
  return titles.map(applyMetadataOverride);
}