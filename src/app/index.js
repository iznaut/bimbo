import * as path from "node:path"
import { platform } from "node:os"

import winston from "winston"
import { app, globalShortcut, ipcMain, Menu } from "electron"

import {
    APP_SETTINGS,
    openExternalUrl,
    showMessageBox,
    LOG_PATH,
} from "./electron.js"
import config from "../config/index.js"
import projects from "./projects.js"
import { deploy, getNeocitiesApiKey } from "../lib/deploy.js"
import strings from "../config/strings.js"
import urls from "../config/urls.js"
import { build } from "../lib/site-generator.ts"
// import { resolveHandle as resolveBlueskyHandle } from "../bluesky/main.js"
import { createNewProject, activeProject } from "../index.js"
import { checkVersion, CURRENT_VERSION } from "./version.js"
import {
    initializeTray,
    rebuildTray,
    showUpdateNoticeInTray,
} from "./tray/index.js"
import { configureCrashReporting } from "./bugsplat.js"

global.logger = winston.createLogger({
    level: "info",
    format: winston.format.json(),
    transports: [
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.simple(),
                winston.format.colorize({ all: true }),
            ),
        }),
    ],
})

configureCrashReporting()

Menu.setApplicationMenu(null) // prevent electron's default menu

app.whenReady().then(() => {
    logger.add(
        new winston.transports.File({
            filename: LOG_PATH,
            handleRejections: true,
            humanReadableUnhandledException: true,
        }),
    )

    logger.info(strings.logMsg.logPath(LOG_PATH))
    logger.info(strings.app.titleWithVersion(CURRENT_VERSION))

    // hide dock icon on mac
    if (platform() === "darwin") {
        app.dock.hide()
    }

    projects.initialize()

    initializeTray()

    globalShortcut.register("CommandOrControl+Alt+R", clearConfig)

    // keeps app open with no real windows
    app.on("window-all-closed", () => {})

    if (projects.activeIndex == -1 && !config.DEV_MODE) {
        openExternalUrl(urls.tutorial)
    }

    checkVersion(showUpdateNoticeInTray)

    logger.info(strings.logMsg.ready)
})

export function clearConfig() {
    logger.info(strings.logMsg.configClearTry)
    APP_SETTINGS.clear()
    projects.activeIndex = -1
    rebuildTray()
    showMessageBox(strings.app.configClear)
    logger.info(strings.logMsg.configClearSuccess)
}

ipcMain.on("form", async function (event, formData) {
    if (event.senderFrame.origin !== "file://") {
        logger.warn(
            `received form submission from external URL ${event.senderFrame.url}`,
        )
        return
    }

    if (formData.id === "new-project") {
        handleNewProjectForm(formData)
    } else if (formData.formType === "deploy") {
        handleDeployForm(formData)
    } else {
        logger.warn(
            `unknown form id "${formData.id}" with type "${formData.formType}"`,
        )
    }
})

async function handleNewProjectForm(formData) {
    // TODO validate project title as valid folder name
    const destinationPath = path.join(formData.projectRoot, formData.title)

    // TODO throw error if fails
    await createNewProject(destinationPath, formData.starter)

    projects.activeIndex = projects.add(destinationPath)

    rebuildTray()
}

async function handleDeployForm(formData) {
    const newSecrets = {} // saved to secrets.yaml
    const ephemeral = {} // not saved, but required for deploy

    switch (formData.id) {
        case "nekoweb":
            newSecrets.deployment = {
                provider: formData.id,
                domain: formData.domain,
                apiKey: formData.apiKey,
            }
            break
        case "neocities": {
            // TODO support api key provided by user instead of user/pass
            const apiKey = await getNeocitiesApiKey(
                formData.username,
                formData.password,
            )
            if (!apiKey) {
                showMessageBox(strings.popups.deployFail(formData.id), "error")
                break
            }
            newSecrets.deployment = {
                provider: formData.id,
                apiKey: apiKey,
            }
            break
        }
        case "other":
            newSecrets.deployment = {
                provider: formData.id,
                name: formData.name,
                host: formData.host,
                port: formData.port,
                siteRoot: formData.siteRoot,
                username: formData.username,
                // TODO keypath
            }
            ephemeral.password = formData.password
            break
        case "other-password":
            ephemeral.password = formData.password
            break
        // TODO move this somewhere else
        // case "bluesky":
        //     newSecrets.integrations = {
        //         bluesky: {
        //             handle: formData.handle, // TODO do we need this? will it break if changed?
        //             userId: await resolveBlueskyHandle(formData.handle),
        //             appPassword: formData.appPassword,
        //             // TODO check that password matches expected "xxxx-xxxx-xxxx-xxxx" format for app passwords
        //         },
        //     }
        //     break
        default:
            break
    }

    await activeProject.updateSecrets(newSecrets)

    // TODO oh god test this before shipping
    await build() // .then?

    // await setTimeout(1000) // HACK to get around build not finishing in time for deploy

    try {
        await deploy(ephemeral)
    } catch (err) {
        logger.error(err)
    }
}
