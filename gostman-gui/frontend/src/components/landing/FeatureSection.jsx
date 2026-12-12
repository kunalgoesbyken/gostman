import { BrandStrip } from "../ui/brandIcon"
import captureShot from "../../assets/landing/capture.webp"
import docsShot from "../../assets/landing/docs.webp"
import terminalShot from "../../assets/landing/term-tui.webp"
import { ArrowLink } from "./ArrowLink"
import { FeatureOverview } from "./FeatureOverview"
import { GitDiffMock } from "./GitDiffMock"
import { ImageZoom } from "./ImageZoom"
import { InstallCommands } from "./InstallCommands"
import { LandingBand } from "./LandingBand"
import { SecretFlow } from "./SecretFlow"
import { SplitHeading } from "./SplitHeading"
import { TUI_INSTALLS } from "./packageManagers"
import { revealStep } from "./revealStep"

const shot = (image, width, height, alt) => (
  <ImageZoom src={image} alt={alt}>
    <img src={image} alt={alt} width={width} height={height} loading="lazy" decoding="async" className="landing-frame h-auto w-full" />
  </ImageZoom>
)

const GIT_FEATURE = {
  title: "Collections are files in your repo",
  description: "One YAML file per request, reviewed in pull requests. Diff, commit and push from the app, free.",
  brands: ["github", "gitlab"],
  visual: <GitDiffMock />,
}

const SECRET_FEATURE = {
  title: "Secrets never touch the file",
  description: "Mark a variable as secret and only its name is saved. The value stays in your keychain or vault.",
}

const SCREENSHOT_FEATURES = [
  {
    title: "Real traffic becomes requests",
    description: "Point your app at Gostman, watch each call arrive and save the ones you need.",
    visual: shot(captureShot, 1400, 1000, "The capture dialog listing five forwarded calls with the response of one shown below"),
  },
  {
    title: "No account, even on the web",
    description: "Open the web app without signing up, and share a folder as an encrypted link or one HTML docs page.",
    visual: shot(docsShot, 1860, 1162, "A generated documentation page with a sidebar of requests and the details of one"),
  },
  {
    title: "Also in your terminal",
    description: "gostman tui opens your collection in a terminal, and you can install it on its own, without the desktop app.",
    extra: (
      <>
        <InstallCommands installs={TUI_INSTALLS} what="the terminal UI" />
        <ArrowLink href="/terminal-api-client" className="mt-5">Terminal API clients compared</ArrowLink>
      </>
    ),
    visual: shot(terminalShot, 2070, 1048, "gostman tui showing a tree of requests, the Create a todo request and its 201 Created response with 3 of 3 checks passed"),
  },
]

function FeatureText({ feature }) {
  return (
    <>
      <SplitHeading text={feature.title} size="feature" />
      <p className="landing-lead reveal-on-scroll mt-4 max-w-md" style={revealStep(1)}>{feature.description}</p>
      {feature.brands && (
        <div className="reveal-on-scroll mt-5" style={revealStep(2)}>
          <BrandStrip brands={feature.brands} />
        </div>
      )}
      {feature.extra && (
        <div className="reveal-on-scroll mt-6" style={revealStep(2)}>
          {feature.extra}
        </div>
      )}
    </>
  )
}

function FeatureRow({ feature, isTinted }) {
  return (
    <LandingBand isTinted={isTinted} className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
      <div className="min-w-0 lg:col-span-4">
        <FeatureText feature={feature} />
      </div>
      <div className="reveal-on-scroll min-w-0 lg:col-span-8">{feature.visual}</div>
    </LandingBand>
  )
}

export function FeatureSection() {
  return (
    <div id="features">
      <FeatureRow feature={GIT_FEATURE} />
      <LandingBand isTinted>
        <FeatureText feature={SECRET_FEATURE} />
        <div className="reveal-on-scroll mt-10">
          <SecretFlow />
        </div>
      </LandingBand>
      {SCREENSHOT_FEATURES.map((feature, index) => (
        <FeatureRow key={feature.title} feature={feature} isTinted={index % 2 === 1} />
      ))}
      <LandingBand>
        <FeatureOverview />
      </LandingBand>
    </div>
  )
}
