export type Kind = "hardware" | "game" | "blog" | "docs";
export type CatalogKind = Exclude<Kind, "docs">;
export type DocsPageType = "concept" | "guide" | "reference" | "project";

export interface TopicItemRef {
  kind: Kind;
  slug: string;
}

export interface Topic {
  id: string;
  label: string;
  keywords: string[];
  kinds?: Kind[];
  items?: TopicItemRef[];
}

export interface Creator {
  github?: string;
  gitlab?: string;
  discord?: string;
}

export interface LinkRef {
  label: string;
  href: string;
}

export interface HeroVideo {
  src: string;
  caption?: string;
}

export interface TocHeading {
  depth: 2 | 3;
  id: string;
  text: string;
}

export interface Item {
  kind: Kind;
  slug: string;
  /** Repo-relative folder path, e.g. "data/games/01_tomba" */
  folder: string;
  /** Repo-relative markdown file path */
  sourcePath: string;
  title: string;
  kicker: string;
  kickerColor?: string;
  desc: string;
  cover?: string;
  coverCaption?: string;
  hideCover?: boolean;
  heroVideos?: HeroVideo[];
  ogImage?: string;
  links: LinkRef[];
  /** Reader-facing markdown body (appendix stripped, media URLs resolved) */
  body: string;
  /** Pre-rendered static HTML from unified/remark/rehype */
  html: string;
  /** Headings extracted with identical github-slugger IDs */
  headings: TocHeading[];
  order: number;
  tags: string[];
  featured?: boolean;
  group?: string;
  venue?: string;
  draft?: boolean;
  author?: string;
  authors?: string[];
  authorAvatar?: string;
  authorBio?: string;
  year?: string;
  date?: string;
  status?: string;
  availability?: string;
  verified?: string;
  provenance?: "core" | "community";
  platform?: string;
  showOnPlatform?: boolean;
  maturity?: string;
  added?: string;
  updated?: string;
  arch?: string;
  repo?: string;
  creator?: Creator;
  download?: string;
  release?: string;
  oses?: string[];
  updates?: { date: string; text: string }[];
  videoUrl?: string;
  layout?: "article";
  /** Docs-specific fields */
  section?: string;
  sectionOrder?: number;
  sectionTitle?: string;
  summary?: string;
  pageType?: DocsPageType;
  repos?: string[];
}

export interface DocsSection {
  slug: string;
  order: number;
  title: string;
  summary: string;
  path: string;
  index?: Item;
  pages: Item[];
}

export interface DocsNavEntry {
  slug: string;
  path: string;
  title: string;
  summary: string;
  sectionSlug: string;
  sectionTitle: string;
  isSectionIndex: boolean;
}

export interface About {
  eyebrow: string;
  role: string;
  headerName: string;
  heroTitle: string;
  tagline: string;
  bio: string;
  locations: string[];
  email: string;
}

export interface HomeStory {
  title: string;
  body: string;
  image: string;
  alt?: string;
  href: string;
}

export interface HomeFeatured {
  slug: string;
  capability: string;
  cover: string;
  alt?: string;
  headline?: string;
  still?: boolean;
}

export interface HomeAction {
  page: string;
  videoTitle: string;
  project: string;
  poster: string;
  alt?: string;
  blurb: string;
  headline?: string;
}

export interface HomeFeaturedPost {
  slug: string;
  eyebrow: string;
  title: string;
  blurb: string;
  cover: string;
  alt?: string;
  headline?: string;
}

export interface HomeData {
  proof: string[];
  philosophy: string[];
  constraintsIntro: string;
  stories: HomeStory[];
  platformNote: { title: string; body: string };
  featured: HomeFeatured[];
  action: HomeAction[];
  featuredPost?: HomeFeaturedPost;
  sectionTitles: {
    proof: string;
    constraints: string;
    featured: string;
    action: string;
  };
}

export interface TeamHandle {
  label: string;
  value: string;
  href?: string;
}

export interface TeamMember {
  slug: string;
  name: string;
  role: string;
  photo: string | null;
  handles: TeamHandle[];
  bio: string[];
  links?: LinkRef[];
}

export interface TeamData {
  title: string;
  intro: string;
  members: TeamMember[];
}

export interface CreatorEntry {
  login: string;
  creator: Creator;
  items: Item[];
}

export interface CardMedia {
  href: string;
  slug: string;
  title: string;
  kicker: string;
  desc: string;
  kind: CatalogKind;
  look?: CatalogKind;
  color: string;
  image: string;
  video?: string;
  group?: string;
  chips?: { label: string; color: string }[];
  weight?: number;
  added?: string;
  updated?: string;
  tier?: string;
  tierRank?: number;
  oses?: string[];
  features?: string[];
  provenance?: "core" | "community";
  hasDownload?: boolean;
  release?: string;
}

export interface SearchEntry {
  kind: Kind;
  path: string;
  title: string;
  subtitle: string;
  section?: string;
  tags: string[];
  headings?: { id: string; text: string }[];
  text: string;
}
