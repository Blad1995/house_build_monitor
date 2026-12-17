export type HouseMetric = {
  label: string;
  value: string;
};

export type HouseRoom = {
  name: string;
  detail: string;
};

export type HouseFloor = {
  id: string;
  name: string;
  summary: string;
  planSrc: string;
  planFile: string;
  rooms: HouseRoom[];
};

export type HouseDrawing = {
  title: string;
  alt: string;
  src: string;
  file: string;
};

export type HouseProfile = {
  name: string;
  line: string;
  builder: string;
  summary: string;
  catalogUrl: string;
  metrics: HouseMetric[];
  floors: HouseFloor[];
  elevations: HouseDrawing;
};

export const HOUSE: HouseProfile = {
  name: "24 Nomia",
  line: "Gable roof · 6+kk",
  builder: "Dům jedním tahem",
  summary:
    "Two-storey family house from the Klasik range. The entrance is on the side of the house. The ground floor is the active part; the upper floor is the quiet part, and the main bedroom is reached through a walk-in closet.",
  catalogUrl:
    "https://www.dumjednimtahem.cz/katalog/dum-nomia-89321572/katalogovy-list/strecha-sedlova/varianta-6-kk",
  metrics: [
    { label: "Built-up area", value: "110.22 m²" },
    { label: "Floor area", value: "169.76 m²" },
    { label: "People", value: "4–6" },
    { label: "Living rooms", value: "6+kk" },
    { label: "Roof", value: "Gable" },
  ],
  floors: [
    {
      id: "ground",
      name: "Ground floor",
      summary:
        "Side entrance into the vestibule. The largest room is the living room with kitchen. A short hall opposite the dining table leads to the study, a bathroom, and the stairs.",
      planSrc: "/house/ground-floor.png",
      planFile: "frontend/public/house/ground-floor.png",
      rooms: [
        {
          name: "Vestibule",
          detail: "Side entrance, with space for two wardrobes.",
        },
        {
          name: "Technical room",
          detail: "First door on the left. Plant, washer, dryer, and a sink.",
        },
        {
          name: "Pantry or storage",
          detail: "Next to the technical room.",
        },
        {
          name: "Living room with kitchen",
          detail:
            "46.6 m². Three sliding glazed doors and one fixed window. Living area, an L-shaped kitchen with an island, and the dining table between them.",
        },
        {
          name: "Hall",
          detail: "Opposite the dining table. Leads to the study, bathroom, and stairs.",
        },
        {
          name: "Study or guest room",
          detail: "Off the hall.",
        },
        {
          name: "Bathroom",
          detail: "Off the hall.",
        },
        {
          name: "Under-stair storage",
          detail: "Space under the staircase.",
        },
      ],
    },
    {
      id: "upper",
      name: "Upper floor",
      summary:
        "Quiet floor. The family bathroom is opposite the stairs. Three doors open to the children's rooms. The main bedroom is entered through the walk-in closet.",
      planSrc: "/house/upper-floor.png",
      planFile: "frontend/public/house/upper-floor.png",
      rooms: [
        {
          name: "Family bathroom",
          detail: "Opposite the stairs. Bath, shower, double basin, and WC.",
        },
        {
          name: "Children's rooms",
          detail: "Three rooms, each with a door off the landing.",
        },
        {
          name: "Walk-in closet",
          detail: "The way into the main bedroom.",
        },
        {
          name: "Main bedroom",
          detail: "Reached through the walk-in closet.",
        },
      ],
    },
  ],
  elevations: {
    title: "Elevations",
    alt: "Elevations of 24 Nomia with a gable roof",
    src: "/house/elevations.png",
    file: "frontend/public/house/elevations.png",
  },
};
