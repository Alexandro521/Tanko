import { Command, Option } from "commander";
import type { Chapter, MangaInfo } from "../types/types.js";
import { Downloader } from "../functions/downloader.ts";
import { dowloadProgress } from "./indicators.ts";
import { TANKO_META, DOWNLOADS_DEFAULT_DIR, HISTORY_PATH } from "../const.ts";
import { sortChapterList, lexicographicSort, extractChapterSrcByLang, } from "../utils.ts";
import ansi from 'ansi-escapes'
import fs from 'fs'
import constants from "constants";
import path from "path";
import { providerManager } from "../functions/providers.ts";

const sortAndSlice = (result: MangaInfo[] | Chapter[], opts: any) => {
    const offset = Math.min(parseInt(opts.offset), result.length)
    const limit = Math.min(result.length, (parseInt(opts.limit) + offset))
    if ('title' in result[0]) {
        switch (opts.sort) {
            case 'desc':
                (result as MangaInfo[]).sort((a, b) => lexicographicSort(a.title, b.title))
                break
            case 'asc':
                (result as MangaInfo[]).sort((a, b) => lexicographicSort(b.title, a.title))
                break
        }
    } else {
        result = sortChapterList(result as Chapter[], opts.sort)
    }
    return result.slice(offset, limit)
}

export async function CLI() {
    const mng = await providerManager.getInstance()
    const avaliblesProviders = mng.getInstalled().map(e => e.name)
    const program = new Command()
    const providerOption = new Option('-p,--provider <string>', 'The manga provider to use, the default value is mangadex').choices(avaliblesProviders).default('mangadex')
    const sortOrderOption = new Option('-s,--sort <string>', 'order of results').choices(['asc', 'desc']).default('desc')
    const limitOptions = new Option('-l,--limit <number>', 'limit the number of results').default(9999)
    const offsetOption = new Option('-o,--offset <number>', 'initial offset in the results list').default(0)


    program.name('Tanko')
        .description('Manga reader at the terminal')
        .version(TANKO_META.version, '-v,--version', 'output the current version')

    program.command('search')
        .description('search mangas by name')
        .argument('<string>', 'search query')
        .addOption(providerOption)
        .addOption(limitOptions)
        .addOption(sortOrderOption)
        .addOption(offsetOption)
        .action(async (str, opts) => {
            const { Configuration } = await import('../functions/configuration.ts')
            const conf = await Configuration.getInstance()
            const provider = await conf.conf_provider.setProviderByName(opts.provider)
            const result = await provider.search(str)
            const parseArray = sortAndSlice(result, opts) as MangaInfo[]
            console.log(parseArray.map((e, i) => {
                return `${i + 1} | ${e.title} | ${e.src}`
            }).join('\n'))
        })

    program.command('chapter')
        .description('Get a list of chapters using the manga ID')
        .argument('<string>', 'manga src')
        .addOption(providerOption)
        .addOption(limitOptions)
        .addOption(sortOrderOption)
        .addOption(offsetOption)
        .option('-t,--lang <string>', 'preferred language', 'en')
        .option('-d,--download', 'download the results')
        .addOption(new Option('-f,--format <sring>', 'download format').choices(['pdf', 'cbz', 'zip', 'images']).default('pdf'))
        .addOption(new Option('-x,--output <path>', 'save path').default(DOWNLOADS_DEFAULT_DIR))
        .action(async (str, opts) => {
            const { Configuration } = await import('../functions/configuration.ts')
            const conf =  await Configuration.getInstance()
            const provider = await conf.conf_provider.setProviderByName(opts.provider)!
            const mangaInfo = await provider.getMangaInfo(str)
            if (!mangaInfo) throw new Error('Invalid manga ID')
            const result = await provider.getChapterList(str)
            const parseArray = sortAndSlice(result, opts) as Chapter[]
            const outputPath = path.resolve(opts.output)
            try {
                if (fs.existsSync(outputPath)) {
                    const open = fs.openSync(outputPath, constants.O_RDONLY)
                    const info = fs.fstatSync(open)
                    if (!info.isDirectory()) {
                        fs.closeSync(open)
                        console.error(outputPath + ' it is not a directory')
                        process.exit()
                    }
                    fs.closeSync(open)
                    fs.accessSync(outputPath)
                }
            } catch (e) {
                console.error('The exit path is not valid. ' + outputPath)
                process.exit()
            }
            const translatedChapters = parseArray.map(e => {
                const ch = extractChapterSrcByLang(e, opts.lang)
                return {
                    ...e,
                    target: ch
                }
            })
            process.stdout.write(`title: ${mangaInfo.title} chapters: ${result.length} \n`)
            translatedChapters.forEach((e, i) => {
                process.stdout.write(`${i}  |  ${e.number}  |  ${e.target.title}  |  ${e.target.lang}  |  ${e.target.id}\n`)
            })
            if (opts.download) {
                const dw = Downloader.getInstance()
                for (let i = 0; i < translatedChapters.length; i++) {
                    try {
                        process.stdout.write(ansi.cursorSavePosition)
                        const chapter = translatedChapters[i]
                        const pages = await provider.getChapterPages(chapter.target.id)
                        dowloadProgress(dw, mangaInfo.title, chapter.target.title, pages.length)
                        await dw.download({
                            serverName: provider.name,
                            chapterTitle: chapter.target.title,
                            format: opts.format,
                            mangaTitle: mangaInfo.title,
                            pages: pages
                        }, false, provider.customHeaders, outputPath)
                        await dw.free()
                        process.stdout.write(ansi.cursorRestorePosition + ansi.eraseDown)
                        process.stdout.write(`Downloaded ${chapter.target.title} ${i + 1}/${translatedChapters.length}\n`)
                    } catch (e) {
                        if (e instanceof Error) {
                            console.error(e.message)
                        }
                    }
                }
            }
        })
        program
        .option('--import-history [string]', 'path to the history json file', './history.json')
        .action(async (opts: {importHistory: string | boolean, onConflict: 'ignore' | 'replace'}) => {
            try{
                const {importHistoryJsonV2} = await import('../scripts/migrateHistory.ts')
                const path = typeof opts.importHistory === 'string' ? opts.importHistory : HISTORY_PATH
                if(await importHistoryJsonV2(path)){
                    console.log('import successful')
                }
            }catch(err){
                console.error('Import failed')
                if(err instanceof Error){
                    console.error(err.message)
                }
            }
        })

    return program
}