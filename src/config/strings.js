import config from "./index.js"
import { IS_PLUS_MODE } from "../lib/deploy.js"

export default {
    app: {
        title: config.APP_NAME,
        titleWithVersion: (version) =>
            `💖 ${config.APP_NAME}${IS_PLUS_MODE ? "+" : ""} ssg v${version}`,
        configClear: `${config.APP_NAME} config has been reset to defaults`,
        pauseWatcher: "temporarily pausing project watcher 🙈",
        server: (port) => `preview webserver started on port ${port}`,
        projectFile: `${config.APP_NAME} project file`,
    },
    projects: {
        notLoaded: "no project loaded",
        loaded: (title) => `loaded project: ${title}`,
        alreadyImported: (path) => `project already imported: ${path}`,
        missing: (path) =>
            `unable to find project file at ${path}, removing from project list`,
    },
    menu: {
        about: "about",
        projects: {
            create: `🆕 create new project`,
            import: `🆒 import existing project`,
        },
        updateAvailable: "🚨 NEW UPDATE AVAILABLE!!!",
        openPreview: `🔗 preview in browser`,
        openEditor: `👩‍💻 edit in vscodium`,
        openFolder: `📂 open project folder`,
        configDeployment: "configure one-click upload",
        configBsky: "configure bluesky integration",
        deploy: (provider) => `🌐 upload to ${provider}`,
        bskyAutoPost: {
            enabled: (handle) => `🦋 autoposting to @${handle}`,
            disabled: "🦋 bluesky autoposting disabled",
        },
        upgrade: `👀 get ${config.APP_NAME}+ for one-click upload!`,
        settings: {
            title: "settings",
            showProjectTitleInMenubar: "show active project title in menubar",
            autoOpenPreview: "open site preview on app/project load",
            submitCrashLogs: "submit crash reports/logs to bimbo central",
        },
        support: {
            title: "support",
            checkForUpdates: "👀 check for updates",
            openDiscord: `🤖 join bimbo discord`,
            sendEmail: `💌 email izzy (she made this)`,
        },
        debug: {
            title: "🔧 debug",
            copyLog: `copy ${config.LOG_FILENAME} to clipboard`,
            openUserData: "open user data folder",
            deleteSecrets: `delete ${config.PROJECT_PATHS.SECRETS_FILE}`,
            clearConfig: "clear projects and config",
        },
        exit: "quit",
    },
    logMsg: {
        ready: "app ready!",
        logPath: (path) => `writing log to ${path}`,
        configClearTry: "attempting config clear",
        configClearSuccess: "config cleared",
        tryEditor: (editor) => `user requested editor ${editor}`,
        missingProject: (path) =>
            `unable to find project, removing from list: ${path}`,
        userConfigSaved: (filepath, keys) =>
            `wrote user config to ${filepath} (${keys.join(", ")})`,
        deployStart: "🌐 user requested deployment",
        postDeployStart: "starting secondary deployment",
        configParseFailed: (filepath) =>
            `failed to parse ${filepath}, site builds paused until fixed`,
    },
    update: {
        none: "no updates available",
        available: (latestVersion) =>
            `version ${latestVersion} available on itch.io`,
        checkFailed: "update check failed",
        logError: (e) => `Error getting latest version: ${e}`,
    },
    popups: {
        configDeploymentTitle: `configure upload - ${config.APP_NAME}`,
        codiumError:
            "VSCodium was not found - if it's installed, please open it and go to View > Command Palette... > Shell Command: Install 'codium' command in PATH",
        disableCrashReporting: {
            title: "disable crash reporting",
            message:
                `hi! jsyk ${config.APP_NAME} only sends data relevant to crashes and the contents of your ${config.APP_NAME}.log file. ` +
                `it's super helpful for improving ${config.APP_NAME} and doesn't contain anything sensitive or identifying. ` +
                `you're welcome to disable it, but i'd really appreciate it if you kept it on. thanks!`,
            confirm: "nah disable please",
            cancel: "oh alright leave it on",
        },
        upgrade: `get ${config.APP_NAME}+ to enable one-click upload!`,
        deployFail: (provider) =>
            `unable to authenticate with ${provider}, please check your credentials and try again`,
        genericError: "something went wrong",
        confirmDeployment: {
            message: (title, provider) =>
                `are you sure you want to upload ${title} to ${provider}?`,
            confirm: "yeah!!",
            cancel: "not yet...",
        },
        confirmDeleteSecrets: {
            message: `are you sure you want to delete ${config.PROJECT_PATHS.SECRETS_FILE} in the current project?`,
            confirm: "do it",
            cancel: "nevermind",
        },
        unsafeUrl: (url) =>
            `woah, you tried to open a URL we don't recognize: ${url}`,
    },
    deployment: {
        auth: {
            success: (provider) => `${provider} auth successful`,
            fail: (provider) => `${provider} auth failed`,
        },
        start: (provider) => `starting upload to ${provider}`,
        finish: {
            success: (isPostDeploy = false) =>
                `${isPostDeploy ? "post-" : ""}upload completed successfully 💅`,
            fail: "upload failed 🙇‍♀️",
        },
        cancel: "upload canceled",
        urlCheck: {
            success: (url) => `confirmed remote page is live: ${url}`,
            fail: (url) => `unable to resolve remote url: ${url}`,
        },
        queuedPosts: "found queued Bluesky posts, beginning post-upload",
        bskyPostSkipped: "skipping Bluesky post for unresolved page",
        nekowebSiteInfoFail: "failed to get site info - check API key is valid",
    },
    generator: {
        bsky: {
            domainVerification: {
                success: (handle, did) =>
                    `successfully created .well-known/atproto-did for ${handle} (${did})`,
                fail: (handle) =>
                    `failed to create .well-known/atproto-did for ${handle}`,
            },
            postSuccess: (url) => `successfully posted to Bluesky! ${url}`,
        },
        buildStart: (isPostDeploy) =>
            `👷‍♀️ ${isPostDeploy ? "post-upload " : ""}site build starting...`,
        buildComplete: (isPostDeploy) =>
            `${isPostDeploy ? "post-upload " : ""}site build completed 💅`,
        missingContentFolder:
            "project is missing required 'content' folder, aborting build",
        missingTemplate: "couldn't find template, using default",
        compileFail: (template) => `failed to compile ${template}`,
        rssFail: "failed to add RSS post",
        monitoring: (path) => `👀 watching ${path} for changes`,
        skipDraft: (path) => `skipping ${path} (draft)`,
    },
}
