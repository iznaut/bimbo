import { readFileSync, readdirSync, existsSync } from "node:fs"
import fs from "node:fs/promises"
import { join as pathJoin } from "node:path"

import { attrs } from "@mdit/plugin-attrs"
import { imgSize } from "@mdit/plugin-img-size"

import electronHelpers from "../handlebars/electron-helpers.js"
import siteHelpers from "../handlebars/site-helpers.js"

export async function getFrontMatter(markdownContent) {
    const fm = (await import("front-matter")).default
    return fm(markdownContent)
}

export async function renderMdToHtml(mdBody) {
    const markdownit = (await import("markdown-it")).default
    const markdownItFootnote = (await import("markdown-it-footnote")).default
    const markdownItHighlightjs = (await import("markdown-it-highlightjs"))
        .default
    const MD = markdownit({
        html: true,
    })
        .use(markdownItFootnote)
        .use(markdownItHighlightjs)
        .use(attrs)
        .use(imgSize)
    return MD.render(mdBody)
}

export function getHandlebarsPartialsFromPath(path) {
    let partials = {}

    if (existsSync(path)) {
        readdirSync(path).forEach(function (filename) {
            let matches = /^([^.]+).hbs$/.exec(filename)
            if (!matches) {
                return
            }
            let name = matches[1]
            let template = readFileSync(pathJoin(path, filename), "utf-8")
            partials[name] = template
        })
    }

    return partials
}

export async function compileWithTemplate(
    templateFilepath,
    data,
    partialsPath,
    isInternalUse = false,
) {
    const handlebarsHelpers = isInternalUse ? electronHelpers : siteHelpers
    const handlebarsPartials = getHandlebarsPartialsFromPath(partialsPath)

    try {
        const Handlebars = (await import("handlebars")).default
        const template = Handlebars.compile(
            await fs.readFile(templateFilepath, "utf-8"),
        )
        return template(data, {
            helpers: handlebarsHelpers,
            partials: handlebarsPartials,
        })
    } catch (error) {
        // TODO move compile fail message?
        // logger.error(strings.generator.compileFail(pageMeta.template))
        logger.error(error.message)
        const encodedError = error.message.replace(
            /[\u00A0-\u9999<>&]/gim,
            function (i) {
                return "&#" + i.charCodeAt(0) + ";"
            },
        )
        return `<pre>${encodedError}</pre>`
    }
}

export async function renderFormToHtml(formName, rendererPath, data = {}) {
    const formMarkdown = await fs.readFile(
        pathJoin(rendererPath, "forms", `${formName}.md`),
        "utf-8",
    )
    const frontMatter = await getFrontMatter(formMarkdown)
    const html = await compileWithTemplate(
        pathJoin(rendererPath, "forms", "base.hbs"),
        {
            ...frontMatter.attributes,
            _content: await renderMdToHtml(frontMatter.body),
            ...data,
        },
        pathJoin(rendererPath, `partials`),
        true,
    )
    return html
}
