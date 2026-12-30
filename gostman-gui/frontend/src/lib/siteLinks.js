const OWNER = "kunalgoesbyken"
export const REPOSITORY = `${OWNER}/gostman`
export const REPOSITORY_URL = `https://github.com/${REPOSITORY}`
export const SPONSOR_URL = `https://github.com/sponsors/${OWNER}`
export const ISSUES_URL = `${REPOSITORY_URL}/issues`
export const TRANSLATIONS_ISSUE_URL = `${ISSUES_URL}/15`
export const TRANSLATE_URL = "https://hosted.weblate.org/engage/gostman/"
export const ALL_RELEASES_URL = `${REPOSITORY_URL}/releases`
export const RELEASES_URL = `${ALL_RELEASES_URL}/latest`
export const RELEASE_DOWNLOAD_URL = `${RELEASES_URL}/download`
export const HOMEBREW_TAP = `${OWNER}/tap`
export const SCOOP_BUCKET_URL = `https://github.com/${OWNER}/scoop-gostman`
export const GO_MODULE = `github.com/${REPOSITORY}`
export const SEEDFALL_URL = `https://github.com/${OWNER}/seedfall`
export const ALTERNATIVETO_URL = "https://alternativeto.net/software/gostman/about/?utm_source=badge&utm_medium=referral"
export const ALTERNATIVETO_BADGE_URL = "https://alternativeto.net/static/badges/badge-wide-dark.svg"
export const EASYLAUNCH_URL = "https://easylaunch.dev/dev-tools/gostman"
export const EASYLAUNCH_BADGE_DARK_URL = "https://easylaunch.dev/badge/easylaunch-badge-dark.svg"
export const NICKLAUNCHES_URL = "https://nicklaunches.com/products/gostman/"
export const NICKLAUNCHES_BADGE_DARK_URL = "https://nicklaunches.com/badges/featured-dark.png"
export const USEFULSHELF_URL = "https://usefulshelf.co/apps/gostman?utm_source=gostman.com&utm_medium=referral&utm_campaign=badge&utm_content=lime"
export const USEFULSHELF_BADGE_URL = "https://usefulshelf.co/badge/gostman.svg?theme=lime"
export const FAZIER_URL = "https://fazier.com/launches/gostman.com"
export const FAZIER_BADGE_DARK_URL = "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=dark"
export const CAPYLAUNCH_URL = "https://capylaunch.com/tools/gostman"
export const CAPYLAUNCH_BADGE_DARK_URL = "https://capylaunch.com/badge.svg?site=8d7ec4d7-53d9-450b-81e5-accaa028d726&theme=dark"

export const SOLAR_ICONS_URL = "https://www.figma.com/community/file/1166831539721848736"
export const CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/"

export const DEFAULT_SITE_URL = "https://gostman.com"

export const SITE_URL = typeof __SITE_URL__ === "string" ? __SITE_URL__ : DEFAULT_SITE_URL
export const SITE_HOST = new URL(SITE_URL).host
export const WEB_APP_ADDRESS = `${SITE_HOST}/web`

export const isHostedSite = () => window.location.origin === new URL(docsUrl()).origin

export function docsUrl(path = "") {
  return path ? `${SITE_URL}/docs/${path}` : `${SITE_URL}/docs`
}
