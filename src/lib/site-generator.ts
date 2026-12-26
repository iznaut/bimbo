import fs from "node:fs/promises"
import { existsSync } from "node:fs"
import path from "node:path"

import { activeProject, Project } from "../index.js" // TODO build() should accept a project argument
import strings from "../config/strings.js"
import { getProjectContent } from "./content.ts"
import { compileWithTemplate } from "./templater.js"
import { clearDirectory } from "./util.ts"
import { processProjectPages } from "./pages.ts"

// temporary type assist for activeProject
const getActiveProject = () => activeProject as null | Project

let building = false

export type SiteData = {
    _content: Awaited<ReturnType<typeof getProjectContent>>
    _globals: Record<string, any>
    _collections: Record<string, any[]>
}

export async function build(isPostDeploy = false) {
    const project = getActiveProject()
    if (!project || building) return

    building = true
    console.time("build")
    logger.info(strings.generator.buildStart(isPostDeploy))

    // delete previous build
    await clearDirectory(project.paths.OUTPUT)

    const content = await getProjectContent(project)

    const data: SiteData = {
        _content: content,
        _globals: project.globals_meta,
        _collections: {},
    }

    const { pages, collections } = await processProjectPages(project, data)
    data._collections = collections

    // create output dirs
    const outputPaths: string[] = []
    for (const { file } of pages) {
        if (!file.relativePath) continue
        if (outputPaths.includes(file.relativePath)) continue
        const outputDir = path.join(project.paths.OUTPUT, file.relativePath)
        if (existsSync(outputDir)) continue
        // could be more efficient by only creating deepest dirs
        await fs.mkdir(outputDir, { recursive: true })
    }

    const partialsPath = path.join(project.paths.PARTIALS)
    await Promise.all(
        pages.map(async (page) => {
            const pageData = page.type === ".md" ? page.data : {}
            const compiled = await compileWithTemplate(
                page.type === ".md" ? page.template : page.file.fullPath,
                { ...data, ...pageData },
                partialsPath,
            )
            await fs.writeFile(page.outputPath, compiled)
        }),
    )

    // copy static pages
    await fs.cp(
        project.paths.STATIC,
        path.join(project.paths.OUTPUT, "static"), // TODO don't hardcode "static"
        { recursive: true },
    )

    console.timeEnd("build")
    building = false
}
