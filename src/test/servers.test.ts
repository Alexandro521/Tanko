//import {mangaServerRegister} from '../servers/port.ts'
import {Configuration} from '../functions/configuration.ts'
import {expect, test, describe} from 'bun:test'
import { extractChapterSrcByLang } from '../utils.ts'
const config = await Configuration.getInstance()

for (const server of mangaServerRegister) {
    const provider = await config.conf_provider.setProviderByName(server.name)
    expect(provider).toBeDefined()
    describe(`Test ${server.name} server`, async () => {
        try {
            test(`search`, async () => {
                let searchResults = await provider!.search('one piece')
                expect(searchResults).toBeDefined()
                expect(searchResults.length).toBeGreaterThan(0)
                expect(searchResults[0]!.src).toBeDefined()
            })
            test(`chaining`, async () => {
                let populars = await provider!.getPopulars()
                expect(populars).toBeDefined()
                expect(populars.length).toBeGreaterThan(0)
                let recently = await provider!.getLastMangas()
                expect(recently).toBeDefined()
                expect(recently.length).toBeGreaterThan(0)
                expect(populars[0]!.src).toBeDefined()
                let mangaInfo = await provider!.getMangaInfo(populars[0]!.src)
                expect(mangaInfo).toBeDefined()
                let chapterList = await provider!.getChapterList(populars[0]!.src)
                expect(chapterList).toBeDefined()
                expect(chapterList.length).toBeGreaterThan(0)
                expect(chapterList[0].translations).toBeDefined()
                const targetChapterSrc = extractChapterSrcByLang(chapterList[0], 'en')
                let chapterPages = await provider!.getChapterPages(targetChapterSrc.id)
                expect(chapterPages).toBeDefined()
                expect(chapterPages.length).toBeGreaterThan(0)
            })
        } catch (e) {
            if (e instanceof Error) {
                console.log(e.message)
            }
        }
    })
}

if(config.conf_browser.isRunning()){
   await config.conf_browser.close()
}