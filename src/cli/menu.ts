import ora from "ora";
import prompts, {type Choice } from "@alex_521/prompts";
import { terminalReader } from "./reader.ts";
import type {
  Chapter,
  ChapterPage,
  DownloadProps,
  HistoryObject2,
  MangaInfo,
  MangaProvider,
  ServerName,
  Translations,
} from "../types/types.ts";
import { DownloadFormat, SignalsCodes, UNITS} from "../types/enum.ts";
import {
  addToUserListPrompt,
  createUserListPropmt,
  downloadFormatOptions,
  historyOptionsPropmts,
  listRecordSelectOptions,
  mainPrompt,
  popularMangaSelectOptions,
  searchPrompt,
  SectionPrompt,
  UserlistConfigPrompt,
  UserListEntriesPrompt,
  UserListPropmt,
  voidPrompt,
  type SectionPromptProps,
} from "./prompts.ts";
import { ChapterSelect, type ChaperSelectOnSelectType } from "./components/chapterList.ts";
import { Configuration } from "../functions/configuration.ts";
import type { LanguageInterface, LanguageErrorMessages, LanguageLoadingStates, LanguageGenericsWords} from "../functions/lang.ts";
import { timeSkipFormater, extractChapterSrcByLang, virtualWindow, debounce } from "../utils.ts";
import { Notify, NotifyType } from "../functions/notify.ts";
import ansi from 'ansi-escapes'
import chalk from "chalk";
import { GLOBAL_STORAGE, WELCOME_MESSAGE } from "../const.ts";
import type { ListRecord, ReadHistoryObject, UserlistsTable } from "../types/database.ts";
import { UserLists } from "../functions/userlists.ts";
import { dowloadProgress } from "./indicators.ts";
import  { type SqliteDB } from "../database/sqlite/sqlite.ts";
import { TimeTracker } from "../trackers/local.ts";
import supportsHyperlinks from "supports-hyperlinks";
import { stdout } from "node:process";
import { CoverRenderer } from "../functions/reader.ts";

let DB: SqliteDB; 
const TIME_TRACKER = TimeTracker.getInstance()
TIME_TRACKER.track('session', 'global', {})

const LOADER = ora();
const CONF = await Configuration.getInstance()

let 
i18nErrors: LanguageErrorMessages,
i18nLoadings: LanguageLoadingStates,
i18nGenerics: LanguageGenericsWords,
i18nLanguage: LanguageInterface

const setI18n = (language: LanguageInterface) => {
  i18nLanguage = language
  i18nLoadings = language.loading_states
  i18nErrors   = language.err_messages
  i18nGenerics = language.generics_words
}

const pushError = (e: any) => {
  if (LOADER.isSpinning)
    LOADER.stop()
  Notify.pushError(e)
}

export async function main() {
  const { SqliteDB } = await import("../database/sqlite/sqlite.ts")
  DB = await SqliteDB.getInstance()
  setI18n( await CONF.getLanguageInterface() )
  let mangaProvider = CONF.conf_provider.provider
  CONF.on('updateprovider', (e) => mangaProvider = e)
  CONF.on('updatelanguage', setI18n)
  try {
    let mainLoop = true
    while (mainLoop) {
      const main = await prompts(mainPrompt());
      if (!main?.target || main.target === SignalsCodes.exit){
          TIME_TRACKER.stop('session')
          break
      }
      switch (main.target) {
        case SignalsCodes.search_section:
          await sectionSearch(mangaProvider);
          break;
        case SignalsCodes.history_section:
          await sectionHistory(mangaProvider);
          break;
        case SignalsCodes.popular_section:
          await sectionPopulars(mangaProvider);
          break;
        case SignalsCodes.user_list_section:
          await userListSection()
          break;
        case SignalsCodes.configuration_section: 
        {
          const { configurationTui }= await import("./configuration.ts");
          await configurationTui();
          break;
        }
        case SignalsCodes.lasted_section:
          await sectionLastest(mangaProvider);
          break;
      }
    }
  } catch (e) {
    pushError(e)
  }
}

async function sectionSearch(server: MangaProvider) {
    const coverRenderer = new CoverRenderer()
  try {
    while (true) {
      const search = await prompts(searchPrompt());
      if (!search?.query) break;
      LOADER.start(`${i18nLoadings.searching} ${search.query}...`);
      const results = await server.search(search.query);

      if (!results || results.length < 1) {
        if (LOADER.isSpinning) 
          LOADER.fail(i18nErrors.no_results.msg);
        continue;
      } else if (LOADER.isSpinning) 
        LOADER.stop();

      let memoizedLastChoice = 0;
      const choices = results.map((result, i): Choice => ({ 
        title: result.title, 
        value: String(i) 
        }),
      );
      coverRenderer.setPages(results.map((e, i): ChapterPage => ({
        page_index: i.toString(),
        src: e.coverImage || 'https://i.imgur.com/vwceyg5.jpeg'
      })
      ))
      const wsc = coverRenderer.getRenderDimension()
      coverRenderer.setCustomHeaders(CONF.conf_provider.provider.customHeaders)
      const coverRendererFn = coverRenderer.getRenderDebounce(300)
      let g = debounce<SectionPromptProps>(() => {
        coverRenderer.fireRender({ invalidateCache: true })
      }, 200)
      while (true) {
        const targetIndex = await prompts(
          SectionPrompt({
            title: i18nLanguage.main_sections.search.alt,
            choices: choices,
            hint: `mangas: ${choices.length}`,
            choiceIndex: memoizedLastChoice,
            type: 'autocomplete',
            ...(CONF.settings.cover_renderer ? {
              onMove: coverRendererFn,
              onWINCH() {
                const wsc = coverRenderer.getRenderDimension()
                this.wsz!.width = wsc.leftside
                g()
              },
              wsz: { width: wsc.leftside }
            } : {})
          })
        );
        if (!targetIndex?.target) {
          break;
        }
        memoizedLastChoice = Number(targetIndex.target);
        const targetResult = results[Number(targetIndex.target)];
        await sectionChapterList(server, targetResult);
      }
    }
  } catch (e) {
    pushError(e)
  }finally{
    coverRenderer.free()
  }
}
async function sectionChapterList(provider: MangaProvider, mangaInfo: MangaInfo, memoizedChapters: Chapter[] | undefined = undefined) {
  try{
  await ChapterSelect(provider, mangaInfo, memoizedChapters, async (e) => {
    const { chapterActions, chapterIndex, chapterLanguage, chaptersList } = e
    if (chapterActions === SignalsCodes.read_chapter) {
      await terminalReader({
        context: mangaInfo,
        chapters: chaptersList,
        startIndex: chapterIndex,
        lang: chapterLanguage,
    })
    } else if (chapterActions === SignalsCodes.download_chapter) {
      await downloadSection(
        mangaInfo,
        chaptersList,
        chapterIndex,
        chapterLanguage,
        provider,
      )
    }
  })
  }catch(e){
    if(e instanceof Error)
      Notify.pushError(e)
  }
}
function castHistoryObject($: ReadHistoryObject): HistoryObject2 {
       return {
      chapter_index: $.chapter_index,
        chapter_src: $.chapter_src,
        lang_iso: $.lang_iso,
        page_index: $.page_index,
        pages_read: $.pages_read,
        read_progress: $.read_progress,
        sort_order: $.sort_order,
        mangainfo: {
          title: $.manga_title,
          src: $.manga_src,
          anilistId: $.manga_anilist_id
        },
        provider: $.manga_provider,
        chapter_title:$.chapter_title
      }
}
async function loadProviderByName(newProvider: ServerName) {
  const currentProvider = CONF.conf_provider.settings.name
  let provInstance = CONF.conf_provider.providerInstance
  if (newProvider !== currentProvider) {
    //LOADER.start(`changing provider to: ${newProvider}`)
    provInstance = await CONF.conf_provider.setProviderByName(newProvider) || provInstance
   // if (LOADER.isSpinning) LOADER.stop()
  }
  return provInstance
}
async function sectionHistory(provider: MangaProvider) {
  const { settings } = CONF
  const historyGroupByManga = settings.history_groupByManga
  let memoryChoicePosition = 0;
    const coverRenderer = new CoverRenderer()
  try {
    while (true) {
      const readHistory = DB.getReadHistory()
      let historyList = settings.history_filterByProvider ? readHistory.filter(e => e.manga_provider === provider.name) : readHistory
      if (historyList.length < 1) {
        await prompts(voidPrompt(i18nErrors.void_Section.msg));
        break;
      }
      if(historyGroupByManga){
        const filterMap: {[key:string]: any} = {}
        const groupHistory = historyList.filter((e) => {
          if (filterMap[e.manga_src] === 1) return false
          else {
            filterMap[e.manga_src] = 1
            return true
          }
        })
        
        historyList = groupHistory;
      }
      const choices = historyList.slice(0, Math.min(historyList.length, settings.history_maxSize))
        .map(
          (e, i): Choice => ({
            title: historyGroupByManga ? e.manga_title : e.chapter_title,
            description: `${historyGroupByManga ? e.chapter_title : e.manga_title} ⏺ ${e.manga_provider} ⏺ ${timeSkipFormater(e.time_diff)}`,
            value: String(i)
          })
        )
      coverRenderer.setPages(historyList.map((_e, i): ChapterPage => ({
        page_index: i.toString(),
        src: 'https://i.imgur.com/vwceyg5.jpeg' //TODO: cover image
      })
      ))
      const wsc = coverRenderer.getRenderDimension()
      coverRenderer.setCustomHeaders(CONF.conf_provider.provider.customHeaders)
      const coverRendererFn = coverRenderer.getRenderDebounce(300)
      let g = debounce<SectionPromptProps>(() => {
        coverRenderer.fireRender({ invalidateCache: true })
      }, 200)
      const historySelect = await prompts(
        SectionPrompt({
          title: i18nLanguage.main_sections.history.title,
          hint: `mangas: ${choices.length}`,
          choiceIndex: memoryChoicePosition,
          choices,
          type: 'autocomplete',
          ...(CONF.settings.cover_renderer ? {
            onMove: coverRendererFn,
            onWINCH() {
              const wsc = coverRenderer.getRenderDimension()
              this.wsz!.width = wsc.leftside
              g()
            },
            wsz: { width: wsc.leftside }
          } : {})
        }),
      );
      if (!historySelect.target) break
      const targetIndex = parseInt(historySelect.target)
      memoryChoicePosition = targetIndex
      const mangaTarget = historyList[targetIndex];
      let optionsSelect = {target: SignalsCodes.exit}
      
      while (true) {
        optionsSelect = await prompts(
          historyOptionsPropmts(mangaTarget.manga_title)
        );
        if (optionsSelect.target === SignalsCodes.list_add) {
          await addToUserListPrompt({
            src: mangaTarget.manga_src,
            title: mangaTarget.manga_title
          })
        } else {
          break
        }
      }
      if (optionsSelect.target === SignalsCodes.delete_from_history) {
        if (settings.history_groupByManga) {
          readHistory.forEach((h) => {
            if (h.manga_src === mangaTarget.manga_src) {
              DB.deleteFromHistory(h.chapter_src)
            }
          })
        } else {
          DB.deleteFromHistory(mangaTarget.chapter_src)
        }
        continue;
      }
      if (!optionsSelect.target || optionsSelect.target === SignalsCodes.exit) {
        continue;
      }
      provider = await loadProviderByName(mangaTarget.manga_provider)
      const historyObject = castHistoryObject(mangaTarget)
      LOADER.start(i18nLoadings.loading_chapters);
      const chapterList = await provider.getChapterList(mangaTarget.manga_src);
      if (LOADER.isSpinning) LOADER.stop();
      if (!chapterList) continue;
      switch (optionsSelect.target) {
        case SignalsCodes.resume_read: {
          await terminalReader({
            context: historyObject,
            chapters: chapterList,
            startIndex: mangaTarget.chapter_index,
            lang: mangaTarget.lang_iso,
        });
          break;
        }
        case SignalsCodes.get_chapters_list:
          await sectionChapterList(provider, { title: mangaTarget.manga_title, src: mangaTarget.manga_src }, chapterList);
          break;
        case SignalsCodes.download_chapter:
          await downloadSection({ title: mangaTarget.manga_title, src: mangaTarget.manga_src },
            chapterList,
            mangaTarget.chapter_index,
            mangaTarget.lang_iso,
            provider,
          )
          break;
        default:
          break;
      }
    }
  } catch (e) {
    pushError(e)
  }finally{
    coverRenderer.free()
  }
}
async function sectionPopulars(server: MangaProvider) {
  const coverRenderer = new CoverRenderer()
  try {
    LOADER.start(i18nLoadings.default_loading);
    const popularList = await server.getPopulars();
    LOADER.stop();
    if (!popularList || popularList.length < 0) {
      await prompts(voidPrompt(i18nErrors.no_results.msg));
      return;
    }
    const popularChoices = popularList.map( (popular, index): Choice => {0
      return {
        title: popular.title,
        description: popular.description?.slice(0, Math.min(
          popular.description.length,
          150
        )),
        value: String(index),
      };
    });
    coverRenderer.setPages(popularList.map((e, i): ChapterPage=>({
        page_index: i.toString(),
        src: e.coverImage || 'https://i.imgur.com/vwceyg5.jpeg'
      })
    ))
    const wsc = coverRenderer.getRenderDimension()
    coverRenderer.setCustomHeaders(CONF.conf_provider.provider.customHeaders)
    const coverRendererFn = coverRenderer.getRenderDebounce(300)
    let g = debounce<SectionPromptProps>(() => {
      coverRenderer.fireRender({invalidateCache: true})
    }, 200)

    let memoryChoicePosition = 0;
    while (true) {
      const sectionPrompt = SectionPrompt({
        title: i18nLanguage.main_sections.popular.title,
        choices: popularChoices,
        hint: `mangas: ${popularChoices.length}`,
        choiceIndex: memoryChoicePosition,
        type: 'autocomplete',
        ...( CONF.settings.cover_renderer ? {
        onMove: coverRendererFn,
        onWINCH(){
          const wsc = coverRenderer.getRenderDimension()
          this.wsz!.width = wsc.leftside
          g()
        },
        wsz: {width: wsc.leftside}
        } : {})
      })
      const mangaSelect = await prompts(sectionPrompt)
      if (!mangaSelect.target) break;
      const targetIndex = parseInt(mangaSelect.target)
      const targetManga = popularList[targetIndex];
      memoryChoicePosition = targetIndex
      const onSelect: ChaperSelectOnSelectType = async (res) =>{
        const {chapterActions, chaptersList, chapterLanguage, chapterIndex} = res
        switch(chapterActions){
          case SignalsCodes.read_chapter: {
            await terminalReader({
              context: targetManga,
              chapters: chaptersList,
              startIndex: chapterIndex,
              lang: chapterLanguage,
            });
            break
          }
          case SignalsCodes.download_chapter: {
              await downloadSection(
                targetManga,
                chaptersList,
                chapterIndex,
                chapterLanguage,
                server
              )
            break
          }
        }
      }
      await ChapterSelect(server, targetManga, undefined, onSelect, popularMangaSelectOptions(targetManga.title))
    }
  } catch (e) {
    pushError(e)
  }finally{
    coverRenderer.free()
    stdout.write(ansi.clearTerminal)
  }
}
async function sectionLastest(server: MangaProvider) {
  const coverRenderer = new CoverRenderer()
  try {
    LOADER.start(i18nLoadings.default_loading);
    const mangaList = await server.getLastMangas();
    LOADER.stop();
    if (!mangaList || mangaList.length < 0) {
      await prompts(voidPrompt(i18nErrors.no_results.msg));
      return;
    }
    const choices = mangaList.map((e, index): Choice => {
      return {
        title: e.title,
        description: e.description?.slice(0, Math.min(
          e.description.length,
          150
        )),
        value: String(index),
      };
    });
    let memoryChoicePositionLastMangas = 0;
    coverRenderer.setPages(mangaList.map((e, i): ChapterPage => ({
      page_index: i.toString(),
      src: e.coverImage || 'https://i.imgur.com/vwceyg5.jpeg'
    })
    ))
    const wsc = coverRenderer.getRenderDimension()
    coverRenderer.setCustomHeaders(CONF.conf_provider.provider.customHeaders)
    const coverRendererFn = coverRenderer.getRenderDebounce(300)
    let g = debounce<SectionPromptProps>(() => {
      coverRenderer.fireRender({ invalidateCache: true })
    }, 200)
    while (true) {
      const mangaIndex = await prompts(
        SectionPrompt({
          title: i18nLanguage.main_sections.recent.title, 
          choices, 
          hint: `mangas: ${choices.length}`, 
          choiceIndex: memoryChoicePositionLastMangas,
          type: 'autocomplete',
          ...(CONF.settings.cover_renderer ? {
            onMove: coverRendererFn,
            onWINCH() {
              const wsc = coverRenderer.getRenderDimension()
              this.wsz!.width = wsc.leftside
              g()
            },
            wsz: { width: wsc.leftside }
          } : {})
        })
      )
      if (!mangaIndex.target) {
        break;
      }
      memoryChoicePositionLastMangas = Number(mangaIndex.target);
      const targetManga = mangaList[Number(mangaIndex.target)];
        await ChapterSelect(server, targetManga, undefined, async (e)=>{
          const {chaptersList, chapterIndex, chapterLanguage, chapterActions } = e
          switch(chapterActions){
            case SignalsCodes.read_chapter:
              await terminalReader({
                  context: targetManga,
                  chapters: chaptersList,
                  lang: chapterLanguage,
                  startIndex: chapterIndex
                });
              break
            case SignalsCodes.download_chapter:
              await downloadSection(
                targetManga, 
                chaptersList, 
                chapterIndex, 
                chapterLanguage, 
                server)
              break
          }
      })
    }
  } catch (e) {
    pushError(e)
  }finally{
    coverRenderer.free()
  }
}
export async function downloadSection(mangaInfo: MangaInfo, chapterList: Chapter[], index: number, lang: Translations, server: MangaProvider, basePath?: string) {
  try {
    const {Downloader} = await import("../functions/downloader.ts")
    let pagesCount = 0;
    const chapterTarget = chapterList[index]
    const chapterTranslate = extractChapterSrcByLang(chapterTarget, lang)
    const downloaderInstace = Downloader.getInstance()
    LOADER.start('Getting pages url\'s...')
    const pagesUrls = await server.getChapterPages(chapterTranslate.id as string)
    LOADER.stop()
    const downloadProps: DownloadProps = {
      chapterTitle: chapterTranslate.title,
      format: DownloadFormat.pdf,
      mangaTitle: mangaInfo.title,
      serverName: server.name,
      pages: pagesUrls,
    }
    downloaderInstace.event.on('done', (_, path) => {
      const noti = Notify.getInstace()
      const title = chalk.underline.blueBright(chapterTranslate.title)
      const link = supportsHyperlinks.stdout ? ansi.link(title, path) + ' downloaded': title +' downloaded\n'+path
       noti.push({
        title: i18nLanguage.configuration.downloads.complete,
        type: NotifyType.event,
        message:
          `${mangaInfo.title} chapter, ${link}`
      })
    })

    const cacheKey = 1445
    while (true) {
      pagesCount = 0
      //process.stdout.write(ansi.clearViewport)
      const format = await prompts(downloadFormatOptions())
      if (!format?.target) {
        downloaderInstace.free()
        break
      }
      downloadProps.format = format.target
      let cacheFlag = false
      const storageProps = <DownloadProps> GLOBAL_STORAGE.get(cacheKey)
      if(storageProps){
        let matchCounter = 0
        const keys = Object.keys(downloadProps).filter(e => e !== 'format' && e !== 'pages')
        keys.forEach( e =>{
            const k = e as keyof DownloadProps
            if(storageProps[k] === downloadProps[k]) matchCounter++
        })
        if(matchCounter >= 3)  cacheFlag = true
        else  {
          GLOBAL_STORAGE.delete(cacheKey)
          await downloaderInstace.free()
        }
      }
      process.stdout.write(ansi.eraseDown)
      dowloadProgress(downloaderInstace, mangaInfo.title, chapterTranslate.title, pagesUrls.length)
      await downloaderInstace.download(downloadProps, cacheFlag, server.customHeaders, basePath)
      GLOBAL_STORAGE.add(cacheKey, downloadProps, 1)
    }
    GLOBAL_STORAGE.delete(cacheKey)
    await downloaderInstace.free()
  } catch (e) {
    if (LOADER.isSpinning) LOADER.stop()
    pushError(e)
  }
}

async function userListSection() {
  let loop = true
  /** displays all user lists */
  while (loop) {
    const options = await prompts(UserListPropmt())
    if (!options.target || (options.target === SignalsCodes.exit)) {
      break
    }
    if (options.target === SignalsCodes.list_create) {
      await createUserListPropmt()
      continue;
    }
    await displayUserList(<UserlistsTable> options.target)
  }
}

async function displayUserList(list: UserlistsTable) {
    const coverRenderer = new CoverRenderer()
  try{
  let mainLoop = true
  const history = DB.getReadHistory()
  const entries = DB.getUserListEntries(list.id)
  coverRenderer.setPages(entries.map((_e, i): ChapterPage => ({
      page_index: i.toString(),
      src: 'https://i.imgur.com/vwceyg5.jpeg' //TODO: img cover
    })
    ))
    const wsc = coverRenderer.getRenderDimension()
    coverRenderer.setCustomHeaders(CONF.conf_provider.provider.customHeaders)
    const coverRendererFn = coverRenderer.getRenderDebounce(300)
    let g = debounce<SectionPromptProps>(() => {
      coverRenderer.fireRender({ invalidateCache: true })
    }, 200)
  while (mainLoop) {
    const entriesPrompt = SectionPrompt({
        title: `${i18nLanguage.main_sections.my_list.title} > ${list.name}`,
        choices: UserListEntriesPrompt(list),
        type: 'autocomplete',
      ...(CONF.settings.cover_renderer ? {
        onMove: coverRendererFn,
        onWINCH() {
          const wsc = coverRenderer.getRenderDimension()
          this.wsz!.width = wsc.leftside
          g()
        },
        wsz: { width: wsc.leftside }
      } : {})
    })
    const entriesPropmt = await prompts(entriesPrompt)
    if (
      !entriesPropmt.target || 
      entriesPropmt.target === SignalsCodes.exit
    ) break

    /**
     * verifying that the list has not been deleted.
     * If the list has already been deleted,
     * continuing in the loop causes an error that crashes the program.
     */
    if (entriesPropmt.target === SignalsCodes.list_conf) {
      await UserlistConfigPrompt(list)
      if (UserLists.exists(list.id)) {
        list = UserLists.getUserList(list.id)!
      } else {
        break
      }
      continue
    } 
      const target = <ListRecord>entriesPropmt.target
      let childLoop = true
      const historyIndex = history.findIndex((e)=> e.manga_src === target.manga_id)
      while (childLoop) {
        let promptObject = listRecordSelectOptions(`${list.name} > ${target.title}`)
        /**
         * If the selected manga is not in the reading history,
         *  we remove the first element from the options array 
         * so that the option with the code 'resume_read' is not visible.
         */
        if(historyIndex < 0){
          (<Choice[]>promptObject.choices).shift()
        }
        const options = await prompts(promptObject)
        if (!options.target || options.target === SignalsCodes.exit) break
        switch (options.target) {
          case SignalsCodes.resume_read: {
            try{
              const historyObject = history[historyIndex]
              const provider = await loadProviderByName(historyObject.manga_provider)
              if(!LOADER.isSpinning) LOADER.start(i18nLoadings.loading_chapters)
              const chapters = await provider.getChapterList(historyObject.manga_src)
              if(LOADER.isSpinning) LOADER.stop()
              await terminalReader({
                chapters,
                context: castHistoryObject(historyObject),
                lang: historyObject.lang_iso,
                startIndex: historyObject.chapter_index
              })
              break
            }catch(e){
              if(LOADER.isSpinning) LOADER.stop()
              if(e instanceof Error){
                Notify.pushError(e)
              }
            }
            break
          }
          case SignalsCodes.list_add: {
            await addToUserListPrompt({src: target.manga_id, title: target.title})
            break
          }
          case SignalsCodes.list_remove: {
            UserLists.removeFromList(list.id, target.manga_id)
            Notify.pushMessage(`${target.title} has been removed from the ${list.name} list`)
            childLoop = false
            break
          }
          case SignalsCodes.get_chapters_list: {
            try{
              const mangaInfo = historyIndex > -1 ? history[historyIndex].manga_provider :  DB.getMangaInfoById(target.manga_id)?.provider
              if (mangaInfo && await loadProviderByName(mangaInfo as ServerName)) {
              await sectionChapterList(
                CONF.conf_provider.providerInstance,
                { src: target.manga_id, title: target.title })
              }
              break
            }catch(e){
              if( e instanceof Error)
                Notify.pushError(e)
            }
          }
        }
      }
  }
}catch(err){
  if(err instanceof Error)
    Notify.pushError(err)
}finally{
  coverRenderer.free()
}
}