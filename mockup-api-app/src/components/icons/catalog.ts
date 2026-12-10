// The icon catalog that projects and resources pick from: Solar linear icons by category.
// The keys are stored on the server; never rename or remove one, only add.

import type { ComponentType, SVGProps } from "react";

import IconFolder from "~icons/solar/folder-linear";
import IconDatabase from "~icons/solar/database-linear";
import IconBox from "~icons/solar/box-linear";
import IconLayers from "~icons/solar/layers-linear";
import IconGrid from "~icons/solar/grid-2x2-linear";
import IconStar from "~icons/solar/star-linear";
import IconHeart from "~icons/solar/heart-linear";
import IconBookmark from "~icons/solar/bookmark-linear";
import IconFlag from "~icons/solar/flag-linear";
import IconTag from "~icons/solar/tag-linear";
import IconBolt from "~icons/solar/bolt-linear";
import IconSparkles from "~icons/solar/sparkles-linear";
import IconTarget from "~icons/solar/target-linear";
import IconPuzzle from "~icons/solar/puzzle-linear";
import IconLightbulb from "~icons/solar/lightbulb-linear";
import IconRocket from "~icons/solar/rocket-linear";
import IconCrown from "~icons/solar/crown-linear";
import IconStore from "~icons/solar/shop-linear";
import IconCart from "~icons/solar/cart-large-linear";
import IconBag from "~icons/solar/bag-linear";
import IconBasket from "~icons/solar/cart-large-minimalistic-linear";
import IconGift from "~icons/solar/gift-linear";
import IconSale from "~icons/solar/sale-linear";
import IconPriceTag from "~icons/solar/tag-price-linear";
import IconBarcode from "~icons/solar/barcode-linear";
import IconQrCode from "~icons/solar/qr-code-linear";
import IconPackage from "~icons/solar/box-minimalistic-linear";
import IconReceipt from "~icons/solar/bill-list-linear";
import IconCoupon from "~icons/solar/ticket-sale-linear";
import IconTShirt from "~icons/solar/t-shirt-linear";
import IconPayments from "~icons/solar/card-linear";
import IconWallet from "~icons/solar/wallet-linear";
import IconBank from "~icons/solar/bank-linear";
import IconMoney from "~icons/solar/banknote-linear";
import IconCoins from "~icons/solar/coins-linear";
import IconPiggyBank from "~icons/solar/piggy-bank-linear";
import IconDollar from "~icons/solar/dollar-linear";
import IconBitcoin from "~icons/solar/bitcoin-linear";
import IconInvoice from "~icons/solar/bill-linear";
import IconTransfer from "~icons/solar/card-transfer-linear";
import IconSafe from "~icons/solar/safe-square-linear";
import IconHandMoney from "~icons/solar/hand-money-linear";
import IconCalculator from "~icons/solar/calculator-linear";
import IconTrading from "~icons/solar/chart-candlestick-linear";
import IconChart from "~icons/solar/chart-linear";
import IconBarChart from "~icons/solar/chart-2-linear";
import IconPieChart from "~icons/solar/pie-chart-2-linear";
import IconGrowth from "~icons/solar/graph-up-linear";
import IconTrend from "~icons/solar/graph-new-up-linear";
import IconPresentation from "~icons/solar/presentation-graph-linear";
import IconRanking from "~icons/solar/ranking-linear";
import IconSpeedometer from "~icons/solar/speedometer-middle-linear";
import IconTable from "~icons/solar/table-linear";
import IconSheet from "~icons/solar/sheet-linear";
import IconPeople from "~icons/solar/users-group-rounded-linear";
import IconUser from "~icons/solar/user-linear";
import IconProfile from "~icons/solar/user-circle-linear";
import IconTeam from "~icons/solar/users-group-two-rounded-linear";
import IconIdCard from "~icons/solar/user-id-linear";
import IconUserCheck from "~icons/solar/user-check-linear";
import IconSignUp from "~icons/solar/user-plus-linear";
import IconHandshake from "~icons/solar/hand-shake-linear";
import IconVolunteer from "~icons/solar/hand-heart-linear";
import IconAccessibility from "~icons/solar/accessibility-linear";
import IconChat from "~icons/solar/chat-round-linear";
import IconMessage from "~icons/solar/chat-square-linear";
import IconMail from "~icons/solar/letter-linear";
import IconInbox from "~icons/solar/inbox-linear";
import IconPhone from "~icons/solar/phone-linear";
import IconCall from "~icons/solar/phone-calling-linear";
import IconBell from "~icons/solar/bell-linear";
import IconMegaphone from "~icons/solar/megaphone-linear";
import IconMicrophone from "~icons/solar/microphone-linear";
import IconVideoCall from "~icons/solar/videocamera-linear";
import IconSend from "~icons/solar/send-square-linear";
import IconShare from "~icons/solar/share-linear";
import IconTranslate from "~icons/solar/translation-linear";
import IconContent from "~icons/solar/document-text-linear";
import IconDocuments from "~icons/solar/documents-linear";
import IconFile from "~icons/solar/file-linear";
import IconNotebook from "~icons/solar/notebook-linear";
import IconNotes from "~icons/solar/notes-linear";
import IconList from "~icons/solar/clipboard-list-linear";
import IconChecklist from "~icons/solar/checklist-linear";
import IconArchive from "~icons/solar/archive-linear";
import IconPen from "~icons/solar/pen-linear";
import IconPosts from "~icons/solar/posts-carousel-vertical-linear";
import IconLibrary from "~icons/solar/library-linear";
import IconSpreadsheet from "~icons/solar/file-spreadsheet-linear";
import IconImage from "~icons/solar/gallery-linear";
import IconCamera from "~icons/solar/camera-linear";
import IconVideo from "~icons/solar/video-frame-play-horizontal-linear";
import IconCinema from "~icons/solar/clapperboard-play-linear";
import IconMusic from "~icons/solar/music-note-linear";
import IconPlaylist from "~icons/solar/playlist-linear";
import IconHeadphones from "~icons/solar/headphones-round-linear";
import IconPodcast from "~icons/solar/podcast-linear";
import IconRadio from "~icons/solar/radio-linear";
import IconTv from "~icons/solar/tv-linear";
import IconPlay from "~icons/solar/play-circle-linear";
import IconPalette from "~icons/solar/palette-linear";
import IconTheater from "~icons/solar/masks-linear";
import IconEducation from "~icons/solar/book-linear";
import IconReading from "~icons/solar/book-bookmark-linear";
import IconGraduation from "~icons/solar/square-academic-cap-linear";
import IconSchool from "~icons/solar/map-point-school-linear";
import IconCourse from "~icons/solar/notebook-bookmark-linear";
import IconScience from "~icons/solar/atom-linear";
import IconLab from "~icons/solar/flask-linear";
import IconTelescope from "~icons/solar/telescope-linear";
import IconGlobe from "~icons/solar/globe-linear";
import IconCertificate from "~icons/solar/diploma-verified-linear";
import IconBrain from "~icons/solar/brain-linear";
import IconHomework from "~icons/solar/pen-new-square-linear";
import IconAchievement from "~icons/solar/medal-ribbon-star-linear";
import IconHealth from "~icons/solar/heart-pulse-linear";
import IconHospital from "~icons/solar/hospital-linear";
import IconStethoscope from "~icons/solar/stethoscope-linear";
import IconPill from "~icons/solar/pill-linear";
import IconPills from "~icons/solar/pills-linear";
import IconSyringe from "~icons/solar/syringe-linear";
import IconMedicalKit from "~icons/solar/medical-kit-linear";
import IconThermometer from "~icons/solar/thermometer-linear";
import IconDna from "~icons/solar/dna-linear";
import IconVirus from "~icons/solar/virus-linear";
import IconBandage from "~icons/solar/adhesive-plaster-linear";
import IconMedicalRecord from "~icons/solar/document-medicine-linear";
import IconSleep from "~icons/solar/sleeping-linear";
import IconMeditation from "~icons/solar/meditation-linear";
import IconFitness from "~icons/solar/dumbbell-large-linear";
import IconRunning from "~icons/solar/running-linear";
import IconCycling from "~icons/solar/bicycle-linear";
import IconSwimming from "~icons/solar/swimming-linear";
import IconYoga from "~icons/solar/yoga-mat-linear";
import IconFootball from "~icons/solar/football-linear";
import IconBasketball from "~icons/solar/basketball-linear";
import IconTennis from "~icons/solar/tennis-linear";
import IconHiking from "~icons/solar/hiking-linear";
import IconBoxing from "~icons/solar/boxing-glove-linear";
import IconTrophy from "~icons/solar/cup-star-linear";
import IconStopwatch from "~icons/solar/stopwatch-linear";
import IconStadium from "~icons/solar/sport-field-linear";
import IconRestaurant from "~icons/solar/fork-knife-linear";
import IconChef from "~icons/solar/chef-hat-linear";
import IconPizza from "~icons/solar/pizza-linear";
import IconBurger from "~icons/solar/burger-linear";
import IconCoffee from "~icons/solar/cup-hot-linear";
import IconTea from "~icons/solar/tea-cup-linear";
import IconWine from "~icons/solar/wineglass-linear";
import IconCocktail from "~icons/solar/wineglass-triangle-linear";
import IconBottle from "~icons/solar/bottle-linear";
import IconIceCream from "~icons/solar/ice-cream-cone-linear";
import IconCake from "~icons/solar/cake-linear";
import IconFruit from "~icons/solar/apple-linear";
import IconSeafood from "~icons/solar/fish-linear";
import IconVegan from "~icons/solar/leaf-linear";
import IconPlaces from "~icons/solar/map-point-linear";
import IconMap from "~icons/solar/map-linear";
import IconFlight from "~icons/solar/airplane-linear";
import IconLuggage from "~icons/solar/suitcase-linear";
import IconHotel from "~icons/solar/bed-linear";
import IconCompass from "~icons/solar/compass-linear";
import IconRoute from "~icons/solar/route-linear";
import IconWorld from "~icons/solar/earth-linear";
import IconMountains from "~icons/solar/mountains-linear";
import IconBeach from "~icons/solar/umbrella-linear";
import IconCamping from "~icons/solar/bonfire-linear";
import IconAmusementPark from "~icons/solar/ferris-wheel-linear";
import IconCity from "~icons/solar/city-linear";
import IconBuildings from "~icons/solar/buildings-linear";
import IconLogistics from "~icons/solar/delivery-linear";
import IconTruck from "~icons/solar/truck-linear";
import IconCar from "~icons/solar/car-linear";
import IconBus from "~icons/solar/bus-linear";
import IconMotorbike from "~icons/solar/scooter-linear";
import IconGasStation from "~icons/solar/gas-station-linear";
import IconEvCharging from "~icons/solar/electric-refueling-linear";
import IconParking from "~icons/solar/garage-linear";
import IconTraffic from "~icons/solar/traffic-linear";
import IconContainer from "~icons/solar/container-linear";
import IconFactory from "~icons/solar/factory-linear";
import IconTracking from "~icons/solar/radar-linear";
import IconHome from "~icons/solar/home-linear";
import IconHouse from "~icons/solar/house-linear";
import IconApartments from "~icons/solar/buildings-2-linear";
import IconFurniture from "~icons/solar/sofa-linear";
import IconKey from "~icons/solar/key-linear";
import IconSmartHome from "~icons/solar/smart-home-linear";
import IconLaundry from "~icons/solar/washing-machine-linear";
import IconBath from "~icons/solar/bath-linear";
import IconCleaning from "~icons/solar/broom-linear";
import IconPlants from "~icons/solar/sprout-linear";
import IconMaintenance from "~icons/solar/wrench-linear";
import IconTools from "~icons/solar/toolbox-linear";
import IconConstruction from "~icons/solar/sledgehammer-linear";
import IconGarden from "~icons/solar/flower-linear";
import IconAirConditioning from "~icons/solar/conditioner-linear";
import IconCode from "~icons/solar/code-linear";
import IconMobile from "~icons/solar/smartphone-linear";
import IconLaptop from "~icons/solar/laptop-linear";
import IconMonitor from "~icons/solar/monitor-linear";
import IconTablet from "~icons/solar/tablet-linear";
import IconServer from "~icons/solar/server-linear";
import IconCloud from "~icons/solar/cloud-linear";
import IconCpu from "~icons/solar/cpu-linear";
import IconProgramming from "~icons/solar/programming-linear";
import IconBug from "~icons/solar/bug-linear";
import IconBot from "~icons/solar/bot-linear";
import IconGit from "~icons/solar/git-branch-linear";
import IconIntegration from "~icons/solar/plug-linear";
import IconWifi from "~icons/solar/wi-fi-linear";
import IconBluetooth from "~icons/solar/bluetooth-linear";
import IconWorkflow from "~icons/solar/workflow-linear";
import IconDevices from "~icons/solar/devices-linear";
import IconShield from "~icons/solar/shield-linear";
import IconProtected from "~icons/solar/shield-check-linear";
import IconLock from "~icons/solar/lock-linear";
import IconPassword from "~icons/solar/password-linear";
import IconFingerprint from "~icons/solar/fingerprint-linear";
import IconFaceId from "~icons/solar/face-scan-circle-linear";
import IconAccess from "~icons/solar/key-minimalistic-linear";
import IconPrivate from "~icons/solar/user-lock-linear";
import IconRisk from "~icons/solar/danger-triangle-linear";
import IconForbidden from "~icons/solar/forbidden-circle-linear";
import IconVerified from "~icons/solar/verified-check-linear";
import IconGames from "~icons/solar/gamepad-linear";
import IconDice from "~icons/solar/dice-linear";
import IconChess from "~icons/solar/checkerboard-linear";
import IconGhost from "~icons/solar/ghost-linear";
import IconParty from "~icons/solar/balloon-linear";
import IconCelebration from "~icons/solar/confetti-linear";
import IconSkateboard from "~icons/solar/skateboard-linear";
import IconMagic from "~icons/solar/magic-stick-linear";
import IconFishing from "~icons/solar/fishing-rod-linear";
import IconTicket from "~icons/solar/ticket-linear";
import IconEvents from "~icons/solar/calendar-linear";
import IconAppointment from "~icons/solar/calendar-check-linear";
import IconDate from "~icons/solar/calendar-date-linear";
import IconReminder from "~icons/solar/calendar-mark-linear";
import IconClock from "~icons/solar/clock-circle-linear";
import IconAlarm from "~icons/solar/alarm-linear";
import IconHourglass from "~icons/solar/hourglass-linear";
import IconHistory from "~icons/solar/history-linear";
import IconDay from "~icons/solar/sun-linear";
import IconNight from "~icons/solar/moon-linear";
import IconWeather from "~icons/solar/cloud-sun-linear";
import IconRain from "~icons/solar/cloud-rain-linear";
import IconSnow from "~icons/solar/snowflake-linear";
import IconWind from "~icons/solar/wind-linear";
import IconTemperature from "~icons/solar/temperature-linear";
import IconWater from "~icons/solar/waterdrop-linear";
import IconFire from "~icons/solar/fire-linear";
import IconTree from "~icons/solar/tree-linear";
import IconPlanet from "~icons/solar/planet-linear";
import IconStars from "~icons/solar/stars-linear";
import IconPets from "~icons/solar/paw-linear";
import IconDog from "~icons/solar/dog-linear";
import IconCat from "~icons/solar/cat-linear";
import IconBird from "~icons/solar/bird-linear";
import IconButterfly from "~icons/solar/butterfly-linear";
import IconRabbit from "~icons/solar/rabbit-linear";
import IconTurtle from "~icons/solar/turtle-linear";
import IconBriefcase from "~icons/solar/case-linear";
import IconCompany from "~icons/solar/buildings-3-linear";
import IconKanban from "~icons/solar/kanban-linear";
import IconTasks from "~icons/solar/list-check-linear";
import IconApproval from "~icons/solar/clipboard-check-linear";
import IconSignature from "~icons/solar/pen-2-linear";
import IconLegal from "~icons/solar/gavel-linear";
import IconJustice from "~icons/solar/justice-scale-linear";
import IconHumanResources from "~icons/solar/user-hands-linear";
import IconContract from "~icons/solar/file-check-linear";
import IconSupport from "~icons/solar/chat-round-call-linear";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

/** The categories, in the order the picker shows them, with the keys of their icons. */
export const ICON_CATEGORIES = [
  {
    key: "general",
    icons: [
      "folder",
      "database",
      "box",
      "layers",
      "grid",
      "star",
      "heart",
      "bookmark",
      "flag",
      "tag",
      "bolt",
      "sparkles",
      "target",
      "puzzle",
      "lightbulb",
      "rocket",
      "crown",
    ],
  },
  {
    key: "commerce",
    icons: [
      "store",
      "cart",
      "bag",
      "basket",
      "gift",
      "sale",
      "price-tag",
      "barcode",
      "qr-code",
      "package",
      "receipt",
      "coupon",
      "t-shirt",
    ],
  },
  {
    key: "finance",
    icons: [
      "payments",
      "wallet",
      "bank",
      "money",
      "coins",
      "piggy-bank",
      "dollar",
      "bitcoin",
      "invoice",
      "transfer",
      "safe",
      "hand-money",
      "calculator",
      "trading",
    ],
  },
  {
    key: "analytics",
    icons: [
      "chart",
      "bar-chart",
      "pie-chart",
      "growth",
      "trend",
      "presentation",
      "ranking",
      "speedometer",
      "table",
      "sheet",
    ],
  },
  {
    key: "people",
    icons: [
      "people",
      "user",
      "profile",
      "team",
      "id-card",
      "user-check",
      "sign-up",
      "handshake",
      "volunteer",
      "accessibility",
    ],
  },
  {
    key: "communication",
    icons: [
      "chat",
      "message",
      "mail",
      "inbox",
      "phone",
      "call",
      "bell",
      "megaphone",
      "microphone",
      "video-call",
      "send",
      "share",
      "translate",
    ],
  },
  {
    key: "content",
    icons: [
      "content",
      "documents",
      "file",
      "notebook",
      "notes",
      "list",
      "checklist",
      "archive",
      "pen",
      "posts",
      "library",
      "spreadsheet",
    ],
  },
  {
    key: "media",
    icons: [
      "image",
      "camera",
      "video",
      "cinema",
      "music",
      "playlist",
      "headphones",
      "podcast",
      "radio",
      "tv",
      "play",
      "palette",
      "theater",
    ],
  },
  {
    key: "education",
    icons: [
      "education",
      "reading",
      "graduation",
      "school",
      "course",
      "science",
      "lab",
      "telescope",
      "globe",
      "certificate",
      "brain",
      "homework",
      "achievement",
    ],
  },
  {
    key: "health",
    icons: [
      "health",
      "hospital",
      "stethoscope",
      "pill",
      "pills",
      "syringe",
      "medical-kit",
      "thermometer",
      "dna",
      "virus",
      "bandage",
      "medical-record",
      "sleep",
      "meditation",
    ],
  },
  {
    key: "sports",
    icons: [
      "fitness",
      "running",
      "cycling",
      "swimming",
      "yoga",
      "football",
      "basketball",
      "tennis",
      "hiking",
      "boxing",
      "trophy",
      "stopwatch",
      "stadium",
    ],
  },
  {
    key: "food",
    icons: [
      "restaurant",
      "chef",
      "pizza",
      "burger",
      "coffee",
      "tea",
      "wine",
      "cocktail",
      "bottle",
      "ice-cream",
      "cake",
      "fruit",
      "seafood",
      "vegan",
    ],
  },
  {
    key: "travel",
    icons: [
      "places",
      "map",
      "flight",
      "luggage",
      "hotel",
      "compass",
      "route",
      "world",
      "mountains",
      "beach",
      "camping",
      "amusement-park",
      "city",
      "buildings",
    ],
  },
  {
    key: "transport",
    icons: [
      "logistics",
      "truck",
      "car",
      "bus",
      "motorbike",
      "gas-station",
      "ev-charging",
      "parking",
      "traffic",
      "container",
      "factory",
      "tracking",
    ],
  },
  {
    key: "home",
    icons: [
      "home",
      "house",
      "apartments",
      "furniture",
      "key",
      "smart-home",
      "laundry",
      "bath",
      "cleaning",
      "plants",
      "maintenance",
      "tools",
      "construction",
      "garden",
      "air-conditioning",
    ],
  },
  {
    key: "tech",
    icons: [
      "code",
      "mobile",
      "laptop",
      "monitor",
      "tablet",
      "server",
      "cloud",
      "cpu",
      "programming",
      "bug",
      "bot",
      "git",
      "integration",
      "wifi",
      "bluetooth",
      "workflow",
      "devices",
    ],
  },
  {
    key: "security",
    icons: [
      "shield",
      "protected",
      "lock",
      "password",
      "fingerprint",
      "face-id",
      "access",
      "private",
      "risk",
      "forbidden",
      "verified",
    ],
  },
  {
    key: "games",
    icons: [
      "games",
      "dice",
      "chess",
      "ghost",
      "party",
      "celebration",
      "skateboard",
      "magic",
      "fishing",
      "ticket",
    ],
  },
  {
    key: "time",
    icons: [
      "events",
      "appointment",
      "date",
      "reminder",
      "clock",
      "alarm",
      "hourglass",
      "history",
      "day",
      "night",
    ],
  },
  {
    key: "nature",
    icons: [
      "weather",
      "rain",
      "snow",
      "wind",
      "temperature",
      "water",
      "fire",
      "tree",
      "planet",
      "stars",
    ],
  },
  { key: "animals", icons: ["pets", "dog", "cat", "bird", "butterfly", "rabbit", "turtle"] },
  {
    key: "work",
    icons: [
      "briefcase",
      "company",
      "kanban",
      "tasks",
      "approval",
      "signature",
      "legal",
      "justice",
      "human-resources",
      "contract",
      "support",
    ],
  },
] as const;

export type IconCategory = (typeof ICON_CATEGORIES)[number]["key"];
export type IconKey = (typeof ICON_CATEGORIES)[number]["icons"][number];

/** Every icon key, in catalog order. */
export const ICON_KEYS: readonly IconKey[] = ICON_CATEGORIES.flatMap((category) => category.icons);

export const ICONS: Record<IconKey, IconComponent> = {
  folder: IconFolder,
  database: IconDatabase,
  box: IconBox,
  layers: IconLayers,
  grid: IconGrid,
  star: IconStar,
  heart: IconHeart,
  bookmark: IconBookmark,
  flag: IconFlag,
  tag: IconTag,
  bolt: IconBolt,
  sparkles: IconSparkles,
  target: IconTarget,
  puzzle: IconPuzzle,
  lightbulb: IconLightbulb,
  rocket: IconRocket,
  crown: IconCrown,
  store: IconStore,
  cart: IconCart,
  bag: IconBag,
  basket: IconBasket,
  gift: IconGift,
  sale: IconSale,
  "price-tag": IconPriceTag,
  barcode: IconBarcode,
  "qr-code": IconQrCode,
  package: IconPackage,
  receipt: IconReceipt,
  coupon: IconCoupon,
  "t-shirt": IconTShirt,
  payments: IconPayments,
  wallet: IconWallet,
  bank: IconBank,
  money: IconMoney,
  coins: IconCoins,
  "piggy-bank": IconPiggyBank,
  dollar: IconDollar,
  bitcoin: IconBitcoin,
  invoice: IconInvoice,
  transfer: IconTransfer,
  safe: IconSafe,
  "hand-money": IconHandMoney,
  calculator: IconCalculator,
  trading: IconTrading,
  chart: IconChart,
  "bar-chart": IconBarChart,
  "pie-chart": IconPieChart,
  growth: IconGrowth,
  trend: IconTrend,
  presentation: IconPresentation,
  ranking: IconRanking,
  speedometer: IconSpeedometer,
  table: IconTable,
  sheet: IconSheet,
  people: IconPeople,
  user: IconUser,
  profile: IconProfile,
  team: IconTeam,
  "id-card": IconIdCard,
  "user-check": IconUserCheck,
  "sign-up": IconSignUp,
  handshake: IconHandshake,
  volunteer: IconVolunteer,
  accessibility: IconAccessibility,
  chat: IconChat,
  message: IconMessage,
  mail: IconMail,
  inbox: IconInbox,
  phone: IconPhone,
  call: IconCall,
  bell: IconBell,
  megaphone: IconMegaphone,
  microphone: IconMicrophone,
  "video-call": IconVideoCall,
  send: IconSend,
  share: IconShare,
  translate: IconTranslate,
  content: IconContent,
  documents: IconDocuments,
  file: IconFile,
  notebook: IconNotebook,
  notes: IconNotes,
  list: IconList,
  checklist: IconChecklist,
  archive: IconArchive,
  pen: IconPen,
  posts: IconPosts,
  library: IconLibrary,
  spreadsheet: IconSpreadsheet,
  image: IconImage,
  camera: IconCamera,
  video: IconVideo,
  cinema: IconCinema,
  music: IconMusic,
  playlist: IconPlaylist,
  headphones: IconHeadphones,
  podcast: IconPodcast,
  radio: IconRadio,
  tv: IconTv,
  play: IconPlay,
  palette: IconPalette,
  theater: IconTheater,
  education: IconEducation,
  reading: IconReading,
  graduation: IconGraduation,
  school: IconSchool,
  course: IconCourse,
  science: IconScience,
  lab: IconLab,
  telescope: IconTelescope,
  globe: IconGlobe,
  certificate: IconCertificate,
  brain: IconBrain,
  homework: IconHomework,
  achievement: IconAchievement,
  health: IconHealth,
  hospital: IconHospital,
  stethoscope: IconStethoscope,
  pill: IconPill,
  pills: IconPills,
  syringe: IconSyringe,
  "medical-kit": IconMedicalKit,
  thermometer: IconThermometer,
  dna: IconDna,
  virus: IconVirus,
  bandage: IconBandage,
  "medical-record": IconMedicalRecord,
  sleep: IconSleep,
  meditation: IconMeditation,
  fitness: IconFitness,
  running: IconRunning,
  cycling: IconCycling,
  swimming: IconSwimming,
  yoga: IconYoga,
  football: IconFootball,
  basketball: IconBasketball,
  tennis: IconTennis,
  hiking: IconHiking,
  boxing: IconBoxing,
  trophy: IconTrophy,
  stopwatch: IconStopwatch,
  stadium: IconStadium,
  restaurant: IconRestaurant,
  chef: IconChef,
  pizza: IconPizza,
  burger: IconBurger,
  coffee: IconCoffee,
  tea: IconTea,
  wine: IconWine,
  cocktail: IconCocktail,
  bottle: IconBottle,
  "ice-cream": IconIceCream,
  cake: IconCake,
  fruit: IconFruit,
  seafood: IconSeafood,
  vegan: IconVegan,
  places: IconPlaces,
  map: IconMap,
  flight: IconFlight,
  luggage: IconLuggage,
  hotel: IconHotel,
  compass: IconCompass,
  route: IconRoute,
  world: IconWorld,
  mountains: IconMountains,
  beach: IconBeach,
  camping: IconCamping,
  "amusement-park": IconAmusementPark,
  city: IconCity,
  buildings: IconBuildings,
  logistics: IconLogistics,
  truck: IconTruck,
  car: IconCar,
  bus: IconBus,
  motorbike: IconMotorbike,
  "gas-station": IconGasStation,
  "ev-charging": IconEvCharging,
  parking: IconParking,
  traffic: IconTraffic,
  container: IconContainer,
  factory: IconFactory,
  tracking: IconTracking,
  home: IconHome,
  house: IconHouse,
  apartments: IconApartments,
  furniture: IconFurniture,
  key: IconKey,
  "smart-home": IconSmartHome,
  laundry: IconLaundry,
  bath: IconBath,
  cleaning: IconCleaning,
  plants: IconPlants,
  maintenance: IconMaintenance,
  tools: IconTools,
  construction: IconConstruction,
  garden: IconGarden,
  "air-conditioning": IconAirConditioning,
  code: IconCode,
  mobile: IconMobile,
  laptop: IconLaptop,
  monitor: IconMonitor,
  tablet: IconTablet,
  server: IconServer,
  cloud: IconCloud,
  cpu: IconCpu,
  programming: IconProgramming,
  bug: IconBug,
  bot: IconBot,
  git: IconGit,
  integration: IconIntegration,
  wifi: IconWifi,
  bluetooth: IconBluetooth,
  workflow: IconWorkflow,
  devices: IconDevices,
  shield: IconShield,
  protected: IconProtected,
  lock: IconLock,
  password: IconPassword,
  fingerprint: IconFingerprint,
  "face-id": IconFaceId,
  access: IconAccess,
  private: IconPrivate,
  risk: IconRisk,
  forbidden: IconForbidden,
  verified: IconVerified,
  games: IconGames,
  dice: IconDice,
  chess: IconChess,
  ghost: IconGhost,
  party: IconParty,
  celebration: IconCelebration,
  skateboard: IconSkateboard,
  magic: IconMagic,
  fishing: IconFishing,
  ticket: IconTicket,
  events: IconEvents,
  appointment: IconAppointment,
  date: IconDate,
  reminder: IconReminder,
  clock: IconClock,
  alarm: IconAlarm,
  hourglass: IconHourglass,
  history: IconHistory,
  day: IconDay,
  night: IconNight,
  weather: IconWeather,
  rain: IconRain,
  snow: IconSnow,
  wind: IconWind,
  temperature: IconTemperature,
  water: IconWater,
  fire: IconFire,
  tree: IconTree,
  planet: IconPlanet,
  stars: IconStars,
  pets: IconPets,
  dog: IconDog,
  cat: IconCat,
  bird: IconBird,
  butterfly: IconButterfly,
  rabbit: IconRabbit,
  turtle: IconTurtle,
  briefcase: IconBriefcase,
  company: IconCompany,
  kanban: IconKanban,
  tasks: IconTasks,
  approval: IconApproval,
  signature: IconSignature,
  legal: IconLegal,
  justice: IconJustice,
  "human-resources": IconHumanResources,
  contract: IconContract,
  support: IconSupport,
};

export const isIconKey = (value: unknown): value is IconKey =>
  typeof value === "string" && Object.hasOwn(ICONS, value);
