/**
 * The disease reference table.
 *
 * Every row is general information about one disease, taken from the named public source and shown
 * to the farmer as general information, never as something read from the photo. It lives in the site
 * rather than in the model call, so the model can only ever pick a row and never write one. The same
 * table is used by worker.js.
 *
 * If a disease the model names is not in here, the report says so and sends the farmer to an
 * extension officer instead of inventing a treatment.
 */
export const DISEASES = [
{
  "name": "Late blight",
  "aliases": [
    "late blight",
    "phytophthora infestans",
    "tomato blight"
  ],
  "pathogen": "Phytophthora infestans (water mould)",
  "hosts": [
    "tomato",
    "potato"
  ],
  "spreadRisk": "high",
  "spreadNote": "Spores move on the wind and can travel between neighbouring fields in cool, wet weather. An infected field can collapse within days.",
  "source": "Penn State Extension, Tomato/Potato Late Blight in the Home Garden — extension.psu.edu/tomato-potato-late-blight-in-the-home-garden",
  "actions": [
    {
      "title": "Remove and destroy infected plants",
      "detail": "Pull out badly infected leaves or whole plants, bag them, and burn or bury them far from the field. Do not compost them and do not leave them at the field edge."
    },
    {
      "title": "Keep the canopy dry",
      "detail": "Water at the base in the morning instead of overhead, and give plants more space so leaves dry quickly. Wet leaves for hours are what this disease needs."
    },
    {
      "title": "Ask about a protectant spray early",
      "detail": "If the weather stays cool and wet, ask your local extension officer whether a protectant fungicide is justified. It has to go on before symptoms spread, and any product, dose and safety rule must be confirmed locally."
    }
  ]
},
{
  "name": "Early blight",
  "aliases": [
    "early blight",
    "alternaria solani"
  ],
  "pathogen": "Alternaria solani (fungus)",
  "hosts": [
    "tomato",
    "potato"
  ],
  "spreadRisk": "medium",
  "spreadNote": "Spreads inside a field by rain splash and wind in warm, humid weather, usually more slowly than late blight. It survives between seasons on crop debris.",
  "source": "Penn State Extension, Diagnosing Common Problems in the Vegetable Garden — extension.psu.edu/diagnosing-common-problems-in-the-vegetable-garden",
  "actions": [
    {
      "title": "Take off the worst lower leaves",
      "detail": "Remove the spotted lower leaves and destroy them. They are the source of the splash that infects the leaves above."
    },
    {
      "title": "Keep leaves off the soil",
      "detail": "Stake or mulch so lower leaves do not touch the ground, water at the base, and do not work in the field while the plants are wet."
    },
    {
      "title": "Rotate and plan the next crop",
      "detail": "Do not plant tomato or potato in the same bed next season, and ask your extension officer which resistant varieties are available locally before spending on sprays."
    }
  ]
},
{
  "name": "Septoria leaf spot",
  "aliases": [
    "septoria leaf spot",
    "septoria lycopersici",
    "septoria"
  ],
  "pathogen": "Septoria lycopersici (fungus)",
  "hosts": [
    "tomato"
  ],
  "spreadRisk": "medium",
  "spreadNote": "Spores spread by rain splash and on hands, tools and wet clothing, and survive on crop debris and weed hosts between seasons.",
  "source": "Penn State Extension, Tomato Diseases and Disorders in the Home Garden — extension.psu.edu/tomato-diseases-and-disorders-in-the-home-garden",
  "actions": [
    {
      "title": "Remove spotted leaves and clear debris",
      "detail": "Pick off affected leaves and clear fallen leaves at the end of the season. Do not compost infected material."
    },
    {
      "title": "Work the field dry",
      "detail": "Avoid handling plants when they are wet, water at the base, and keep rows ventilated so leaves dry fast."
    },
    {
      "title": "Ask before spraying",
      "detail": "If it keeps spreading, ask your extension officer about a registered fungicide and about resistant varieties for the next planting."
    }
  ]
},
{
  "name": "Leaf rust (brown rust)",
  "aliases": [
    "leaf rust",
    "brown rust",
    "puccinia triticina",
    "wheat rust"
  ],
  "pathogen": "Puccinia triticina (fungus)",
  "hosts": [
    "wheat",
    "triticale"
  ],
  "spreadRisk": "high",
  "spreadNote": "Rust spores are carried by the wind over long distances, so an outbreak can reach new districts within days to weeks once it starts.",
  "source": "CIMMYT RustTracker, Wheat leaf rust — rusttracker.cimmyt.org; USDA-ARS, Tracking wheat rust on a continental scale",
  "actions": [
    {
      "title": "Walk the field and note the varieties",
      "detail": "Check several spots, not just the edge, and write down which varieties show rust first. That tells you what to change next season."
    },
    {
      "title": "Avoid pushing too much nitrogen",
      "detail": "Heavy nitrogen and very late sowing keep leaves green longer, which gives rust more time. Keep the crop on its normal fertiliser plan."
    },
    {
      "title": "Report it and ask about a fungicide",
      "detail": "Tell your extension officer where and when you saw it, and ask whether a registered fungicide is worth it at this stage. Ask which resistant varieties are recommended for your area next season."
    }
  ]
},
{
  "name": "Stem rust",
  "aliases": [
    "stem rust",
    "black rust",
    "puccinia graminis"
  ],
  "pathogen": "Puccinia graminis (fungus)",
  "hosts": [
    "wheat",
    "barley"
  ],
  "spreadRisk": "high",
  "spreadNote": "Spores travel long distances on the wind, and stem rust can cause severe losses quickly in warm, humid weather.",
  "source": "CIMMYT RustTracker, Wheat stem rust — rusttracker.cimmyt.org",
  "actions": [
    {
      "title": "Report the finding the same day",
      "detail": "Stem rust is worth an early call to your extension officer. Note the field, the variety and how many plants are affected."
    },
    {
      "title": "Do not move infected material",
      "detail": "Avoid moving straw, machinery or workers from an affected patch to clean fields without cleaning up first."
    },
    {
      "title": "Ask about treatment and next season's seed",
      "detail": "Ask whether a registered fungicide is justified now, and which resistant varieties to sow next season."
    }
  ]
},
{
  "name": "Bacterial blight (rice)",
  "aliases": [
    "bacterial blight",
    "bacterial leaf blight",
    "xanthomonas oryzae",
    "rice bacterial blight"
  ],
  "pathogen": "Xanthomonas oryzae pv. oryzae (bacterium)",
  "hosts": [
    "rice"
  ],
  "spreadRisk": "high",
  "spreadNote": "The bacterium spreads with irrigation water, wind-driven rain, and on seed, seedlings and tools. Standing water and wounds from transplanting help it move.",
  "source": "IRRI Rice Doctor, Bacterial blight — knowledgebank.irri.org",
  "actions": [
    {
      "title": "Drain the affected field",
      "detail": "Drain the field for a few days and avoid letting water from it flow into other fields."
    },
    {
      "title": "Clean up stubble and weeds",
      "detail": "Remove infected stubble and weed hosts after harvest, and clean tools and boots when moving between fields."
    },
    {
      "title": "Use clean seed next season",
      "detail": "Ask your extension officer about certified seed and resistant varieties. There is no chemical cure for bacterial blight, so seed and water management are the main controls."
    }
  ]
},
{
  "name": "Black rot (grape)",
  "aliases": [
    "black rot",
    "guignardia bidwellii",
    "grape black rot"
  ],
  "pathogen": "Guignardia bidwellii (fungus)",
  "hosts": [
    "grape"
  ],
  "spreadRisk": "medium",
  "spreadNote": "Spores splash from mummified berries and infected canes during rain, and the disease builds up in a vineyard over several wet seasons.",
  "source": "Penn State Extension, Grape Disease — Black Rot — extension.psu.edu/grape-disease-black-rot",
  "actions": [
    {
      "title": "Remove mummified berries and infected canes",
      "detail": "Take off shrivelled berries and badly infected wood now, and remove them from the vineyard. They are where next season's spores come from."
    },
    {
      "title": "Open up the canopy",
      "detail": "Prune and position shoots so leaves and bunches dry quickly, and keep the ground under the vines clear of weeds."
    },
    {
      "title": "Ask about spray timing before bloom",
      "detail": "If black rot was bad last season, ask your extension officer about registered products and the timing that matters, which is usually from early bloom onward."
    }
  ]
},
{
  "name": "Northern corn leaf blight",
  "aliases": [
    "northern corn leaf blight",
    "northern leaf blight",
    "exserohilum turcicum"
  ],
  "pathogen": "Exserohilum turcicum (fungus)",
  "hosts": [
    "maize",
    "corn"
  ],
  "spreadRisk": "medium",
  "spreadNote": "Spores spread by wind and rain splash, and the fungus survives on maize residue in the field between seasons.",
  "source": "Purdue Extension, Pest & Crop Newsletter — extension.entm.purdue.edu",
  "actions": [
    {
      "title": "Note how far up the plant it has gone",
      "detail": "Check the leaves below and above the ear. Disease that stays on the lower leaves matters less than disease that reaches the upper leaves."
    },
    {
      "title": "Plan rotation and residue management",
      "detail": "Rotate away from maize next season where you can, and manage residue that carries the fungus over."
    },
    {
      "title": "Ask about resistant hybrids first",
      "detail": "Ask your extension officer which hybrids have resistance, and whether a fungicide is justified at this growth stage."
    }
  ]
},
{
  "name": "Downy mildew (cucurbits)",
  "aliases": [
    "downy mildew",
    "pseudoperonospora cubensis",
    "cucurbit downy mildew",
    "cucumber downy mildew"
  ],
  "pathogen": "Pseudoperonospora cubensis (water mould)",
  "hosts": [
    "cucumber",
    "melon",
    "squash",
    "pumpkin"
  ],
  "spreadRisk": "high",
  "spreadNote": "Spores are carried on the wind and can move across regions quickly in cool, humid weather, so cucurbit crops nearby can be hit within days.",
  "source": "Penn State Extension, Cucurbit Downy Mildew updates — extension.psu.edu/cucurbit-downy-mildew-update-june-18-2025",
  "actions": [
    {
      "title": "Check the whole planting today",
      "detail": "Look at the underside of leaves across the field. Downy mildew moves fast, so finding it early is what gives you options."
    },
    {
      "title": "Reduce leaf wetness",
      "detail": "Water at the base in the morning, improve airflow, and avoid overhead irrigation in the evening."
    },
    {
      "title": "Ask about protectant sprays right away",
      "detail": "Ask your extension officer about registered protectant products for cucurbits in your area, because timing matters more than dose with this disease."
    }
  ]
}
];

/** Find a row by the name the model used, including the aliases the model tends to say. */
export function findDisease(name) {
  if (!name) return null;
  const needle = String(name).toLowerCase().trim();
  for (const row of DISEASES) {
    if (row.name.toLowerCase() === needle) return row;
    if (row.aliases.some((a) => a.toLowerCase() === needle)) return row;
  }
  for (const row of DISEASES) {
    if (needle.includes(row.name.toLowerCase())) return row;
    if (row.aliases.some((a) => needle.includes(a.toLowerCase()))) return row;
  }
  return null;
}

/** What the report shows when the disease is not in the table. */
export const GENERAL_ACTIONS = [
  {
    title: "Remove the worst affected leaves",
    detail: "Pick off the leaves that are clearly damaged, bag them, and take them out of the field. Do not leave them at the edge.",
  },
  {
    title: "Keep the canopy dry",
    detail: "Water at the base in the morning instead of overhead, and give the plants room so leaves dry quickly.",
  },
  {
    title: "Ask before you spend",
    detail: "Take one affected leaf to your extension officer before buying any product. The wrong product costs money and can make it worse.",
  },
];

export const NOT_SURE_ACTIONS = [
  {
    title: "Take one more photo",
    detail: "Fill the frame with a single leaf, in daylight, and hold the phone steady. A clearer photo is the fastest way to a real answer.",
  },
  {
    title: "Look at the underside",
    detail: "Turn the leaf over. Many diseases show their clearest sign underneath, and that is what an officer will ask about.",
  },
  {
    title: "Ask an extension officer if it is spreading",
    detail: "If more plants look the same after a few days, take a leaf to your extension officer instead of guessing.",
  },
];
