import aiFoundations from '../assets/images/credentials/ai-foundations.png';
import claudeCode101 from '../assets/images/credentials/claude-code-101.svg';
import claudeCowork from '../assets/images/credentials/claude-cowork.svg';
import aiCapabilities from '../assets/images/credentials/ai-capabilities.svg';
import aiFluency from '../assets/images/credentials/ai-fluency.svg';
import jetbrainsGo from '../assets/images/credentials/jetbrains-go.svg';
import jetbrainsCpp from '../assets/images/credentials/jetbrains-cpp.svg';
import jetbrainsPython from '../assets/images/credentials/jetbrains-python.svg';
import jetbrainsJavascript from '../assets/images/credentials/jetbrains-javascript.svg';
import dataCampGitHubFoundations from '../assets/images/credentials/datacamp-github-foundations.png';
import dataCampIntermediateGitHubConcepts from '../assets/images/credentials/datacamp-intermediate-github-concepts.png';
import dataCampIntroductionToGitHubConcepts from '../assets/images/credentials/datacamp-introduction-to-github-concepts.png';
import dataCampIntermediateGit from '../assets/images/credentials/datacamp-intermediate-git.png';
import dataCampIntroductionToGit from '../assets/images/credentials/datacamp-introduction-to-git.png';
import dataCampWebScrapingInPython from '../assets/images/credentials/datacamp-web-scraping-in-python.png';

interface Credential {
  issuer: string;
  title: string;
  href?: string;
  issued: string;
  image?: ImageMetadata;
  round?: boolean;
  wide?: boolean;
  featured?: boolean;
}

const entries: Credential[] = [
  {
    issuer: 'JetBrains Academy',
    title: 'Tour of Go',
    image: jetbrainsGo,
    wide: true,
    href: 'https://academy.jetbrains.com/api/courses/progress/certificates/files/cert-73D894A5E20631C49B1A0BE3DA18DDCA',
    issued: '2026-12-19',
  },
  {
    issuer: 'JetBrains Academy',
    title: 'C++ Basics',
    image: jetbrainsCpp,
    wide: true,
    href: 'https://academy.jetbrains.com/api/courses/progress/certificates/files/cert-1DD4C07CEA213BC89EE0A020E32C111E',
    issued: '2026-12-19',
  },
  {
    issuer: 'JetBrains Academy',
    title: 'Introduction to Python',
    image: jetbrainsPython,
    wide: true,
    href: 'https://academy.jetbrains.com/api/courses/progress/certificates/files/cert-BD8DFB039CB63361835EA5FAD5ACC0CA',
    issued: '2026-12-18',
  },
  {
    issuer: 'JetBrains Academy',
    title: 'Introduction to JavaScript Programming',
    image: jetbrainsJavascript,
    wide: true,
    href: 'https://academy.jetbrains.com/api/courses/progress/certificates/files/cert-1CCEE6CFF5273174A4BA82227B2C4A44',
    issued: '2026-12-11',
  },
  {
    issuer: 'OpenAI Academy',
    title: 'AI Foundations',
    image: aiFoundations,
    round: true,
    href: 'https://www.credential.net/204574131',
    issued: '2026-12-18',
    featured: true,
  },
  {
    issuer: 'Claude Academy',
    title: 'Claude Code 101',
    image: claudeCode101,
    href: 'https://academy.claude.com/verify/11a303c93b25a06e80834571c4f6748d',
    issued: '2026-10-12',
  },
  {
    issuer: 'Claude Academy',
    title: 'Introduction to Claude Cowork',
    image: claudeCowork,
    href: 'https://academy.claude.com/verify/fcf242d5150a615decee2d13507e6b73',
    issued: '2026-10-12',
  },
  {
    issuer: 'Claude Academy',
    title: 'AI capabilities and limitations',
    image: aiCapabilities,
    href: 'https://academy.claude.com/verify/deac4f7af02b90d88e60565b0cec797d',
    issued: '2026-10-11',
    featured: true,
  },
  {
    issuer: 'Claude Academy',
    title: 'AI Fluency: Framework and foundations',
    image: aiFluency,
    href: 'https://academy.claude.com/verify/139a0b8c99617df0cb7af79ad327b759',
    issued: '2026-10-11',
    featured: true,
  },
  {
    issuer: 'DataCamp',
    title: 'GitHub Foundations',
    image: dataCampGitHubFoundations,
    wide: true,
    issued: '2026-02-10',
  },
  {
    issuer: 'DataCamp',
    title: 'Intermediate GitHub Concepts',
    image: dataCampIntermediateGitHubConcepts,
    wide: true,
    issued: '2026-02-10',
  },
  {
    issuer: 'DataCamp',
    title: 'Introduction to GitHub Concepts',
    image: dataCampIntroductionToGitHubConcepts,
    wide: true,
    issued: '2026-02-10',
  },
  {
    issuer: 'DataCamp',
    title: 'Intermediate Git',
    image: dataCampIntermediateGit,
    wide: true,
    issued: '2026-02-09',
  },
  {
    issuer: 'DataCamp',
    title: 'Introduction to Git',
    image: dataCampIntroductionToGit,
    wide: true,
    issued: '2026-02-09',
  },
  {
    issuer: 'DataCamp',
    title: 'Web Scraping in Python',
    image: dataCampWebScrapingInPython,
    wide: true,
    issued: '2026-02-06',
  },
];

export const credentials = entries.toSorted((a, b) => b.issued.localeCompare(a.issued));

export function selectCredentials(items: Credential[]) {
  const limit = 5;
  if (items.length <= limit) return items;

  const featured = items.filter(item => item.featured);
  return (featured.length ? featured : items).slice(0, limit);
}
