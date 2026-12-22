import fs from "node:fs/promises"
import path from "node:path"

import _ from "lodash"
import { parse as parseYaml } from "yaml"

import { activeProject, Project } from "../index.js" // TODO build() should accept a project argument
import config from "../config/index.js"
import strings from "../config/strings.js"
import { getProjectContent } from "./content.ts"
import { compileWithTemplate, renderMdToHtml } from "./templater.js"
import { clearDirectory, getPropertyByPath } from "./util.ts"

// temporary type assist for activeProject
const getActiveProject = () => activeProject as null | Project

export async function build(isPostDeploy = false) {
    const project = getActiveProject()
    if (!project) return

    console.time("build")
    logger.info(strings.generator.buildStart(isPostDeploy))

    // delete previous build
    await clearDirectory(project.paths.OUTPUT)

    const content = await getProjectContent(project)

    const data = {
        _content: content,
        _globals: project.globals_meta,
        _lists: {} as Record<string, any[]>,
    }

    const pagesDirEntries = await fs.readdir(project.paths.PAGES, {
        recursive: true,
        withFileTypes: true,
    })

    const pageConfigs = pagesDirEntries.filter(
        (dirEntry) =>
            !dirEntry.isDirectory() && path.extname(dirEntry.name) === ".yaml",
    )

    const hbPagesToCompile: {
        template: string
        output: string
        data?: Record<string, any>
    }[] = []

    await Promise.all(
        pageConfigs.map(async (dirEntry) => {
            const fullPath = path.join(dirEntry.parentPath, dirEntry.name)
            const fileContent = await fs.readFile(fullPath, "utf-8")
            const pageConfig = parseYaml(fileContent)
            const relativePath = path.relative(
                project.paths.PAGES,
                dirEntry.parentPath,
            )
            const name = path.basename(
                dirEntry.name,
                path.extname(dirEntry.name),
            )
            if (pageConfig.type === "list") {
                if (name in data._lists) {
                    logger.error(`list "${name}" has multiple definitions`)
                    return
                }
                const collectionContent = getPropertyByPath(
                    content,
                    pageConfig.content,
                )
                const template = path.join(
                    project.paths.TEMPLATES,
                    pageConfig.template,
                )
                const listItems: any[] = []
                data._lists[name] = listItems
                for (const [name, data] of Object.entries(collectionContent)) {
                    const itemData = { ...data }
                    listItems.push(itemData)
                    if (!pageConfig.template) continue
                    const relativeUrl = path.join(
                        relativePath,
                        name + config.BUILT_PAGE_EXTENSION,
                    )
                    itemData._relativeUrl = relativeUrl
                    // TODO detect content type to determine if md rendering is needed
                    itemData.body = await renderMdToHtml(data.body)
                    const output = path.join(project.paths.OUTPUT, relativeUrl)
                    hbPagesToCompile.push({ template, output, data: itemData })
                }
            }
        }),
    )

    await Promise.all(
        pagesDirEntries.map(async (dirEntry) => {
            const relativePath = path.relative(
                project.paths.PAGES,
                dirEntry.parentPath,
            )
            if (/^\[.*\]$/.test(relativePath)) return
            const fullPath = path.join(dirEntry.parentPath, dirEntry.name)
            if (dirEntry.isDirectory()) {
                const outputDir = path.join(
                    project.paths.OUTPUT,
                    relativePath,
                    dirEntry.name,
                )
                await fs.mkdir(outputDir)
                return
            }
            const pageExtension = path.extname(dirEntry.name)

            if (pageExtension !== ".hbs") return
            const pageName = path.basename(dirEntry.name, pageExtension)
            const outputFilename = pageName + config.BUILT_PAGE_EXTENSION
            const outputPath = path.join(
                project.paths.OUTPUT,
                relativePath,
                outputFilename,
            )
            hbPagesToCompile.push({ template: fullPath, output: outputPath })
        }),
    )

    const partialsPath = path.join(project.paths.PARTIALS)
    await Promise.all(
        hbPagesToCompile.map(async (page) => {
            const pageData = page.data || {}
            const compiled = await compileWithTemplate(
                page.template,
                { ...data, ...pageData },
                partialsPath,
            )
            await fs.writeFile(page.output, compiled)
        }),
    )

    // copy static pages
    await fs.cp(
        project.paths.STATIC,
        path.join(project.paths.OUTPUT, config.PROJECT_PATHS.STATIC),
        { recursive: true },
    )

    console.timeEnd("build")
}
