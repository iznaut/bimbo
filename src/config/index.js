import * as path from "node:path"
import pkg from "../../package.json" with { type: "json" }

const DEV_MODE = process.argv.includes("--dev")
const CONFIG_EXTENSION = ".yaml"

const exports = {
    APP_NAME: pkg.name,
    DEV_MODE,
    CONFIG_EXTENSION,
    // CONTENT_EXTENSION: ".md",
    TEMPLATE_EXTENSION: ".hbs",
    BUILT_PAGE_EXTENSION: ".html",
    PAGE_GROUP_PREFIX: "$",
    GENERATED_PREFIX: "_",
    LOG_FILENAME: `${pkg.name}.log`,
    // TODO move ICON into package? actual file?
    ICON: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAABJElEQVR4AayRsWrCUBSGT24plCyVPkJL6dZ2cVfIWrv2bUzWPolrOwfi7qJOiujsqIsIwej9LrmXaEwQ9MKfnPOfcz5ObpRceW4LmH0GrcVHkMzfgxDZ5ap86m4DBp6+/OSx47d0oYvwkMok2e/lyJf8OEDj2+8+vN1Lo+OLjvOyGJBNCm98kyqerLj628h2msrqX78nKXatmKHBAAiQgehhQOSXyABeh3HfNl86bGcMgGHPEweRilO4m8i2OMDzKG7XQRi2F/wyjsMSAGPniSOTW9m/Qw4kG/wkxMhtQJJ/VwnCvSx/17SgSDV7bQJ0BMBgvUyJa8Dj0zazFC+6a/bc+tRKAEw20SBPx2wTcT94p8O6LmcBFJCGhIi4SrWAqqGifwAAAP//2exw9QAAAAZJREFUAwBmLW4hL61AdQAAAABJRU5ErkJggg==",
    VITE_PORT: 6969,
    APP_SETTINGS_DEFAULTS: {
        projects: [],
        activeIndex: -1,
        settings: {
            showProjectTitleInMenubar: true,
            autoOpenPreview: false,
            submitCrashLogs: true,
            bskyAutoPost: true,
        },
    },
    PROJECT_STARTERS_PATH: path.join(
        DEV_MODE ? `${process.cwd()}/resources` : process.resourcesPath,
        "project-starters",
    ),
    EDITOR_COMMAND: "codium",
    PROJECT_PATHS: {
        ROOT: ".",
        CONFIG_FILE: "project" + CONFIG_EXTENSION, // TODO rename to PROJECT_FILE
        SECRETS_FILE: "secrets" + CONFIG_EXTENSION,
        CONTENT: "content",
        // DATA: "data",
        PAGES: "pages",
        TEMPLATES: "pages/[templates]",
        PARTIALS: "pages/[partials]",
        STATIC: "pages/static",
        OUTPUT: "_site",
    },
}

exports.EXTRA_INIT_FILES = [
    // TODO check this stuff works
    {
        filePath: ".gitignore",
        text: `${exports.PROJECT_PATHS.OUTPUT}\n${exports.PROJECT_PATHS.SECRETS_FILE}`,
    },
    {
        filePath: ".vscode/settings.json",
        json: {
            "files.exclude": {
                [`${exports.PROJECT_PATHS.OUTPUT}/**`]: true,
            },
            "files.autoSave": "afterDelay",
        },
    },
]

export default exports
