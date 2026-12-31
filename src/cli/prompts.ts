import type { PromptObject, Choice } from "@alex_521/prompts";
import { SignalsCodes, ConfigurationOptions, DownloadFormat } from "../types/enum.ts";
import chalk from "chalk";
import { PRIMARY_COLOR, WELCOME_MESSAGE } from "../const.ts";
import { Configuration } from "../functions/configuration.ts";
import type { Chapter, TrackerNames, Settings, MangaInfo } from "../types/types.ts";
import { type Key } from "node:readline";
import { Notify } from "../functions/notify.ts";
import ansi from 'ansi-escapes'
import prompts from "@alex_521/prompts";
import supportsTerminalGraphics from "supports-terminal-graphics";
import { LANGUAGE_REGISTER, type LangIso } from "../functions/lang.ts";
import { debounce, fuzzyMatch } from "../utils.ts";
import { UserLists } from "../functions/userlists.ts";
import sanitize from "sanitize-filename";
import type { UserlistsTable } from "../types/database.js";
import { providerManager, type Provider } from "../functions/providers.ts";
import { stripVTControlCharacters } from "node:util";
import supportsHyperlinks from "supports-hyperlinks";
import ora from "ora";
const loader = ora()
const instance = await Configuration.getInstance()
const notify = Notify.getInstace()
let { err_messages, configuration, generics_words, main_sections, chapter_access_options, list, others, loading_states } = await instance.getLanguageInterface()

const strBool = (x: boolean) => x ? configuration.yes : configuration.no
const sectionTitle = (title: string, root?: string) => {
  const s = root ? `${root} > ${title}` : title
  return stripVTControlCharacters(s)
}
instance.on('updatelanguage', async (langInterface) => {
    const lang = langInterface
    configuration = lang.configuration
    main_sections = lang.main_sections
    chapter_access_options = lang.chapter_access_options
    generics_words = lang.generics_words
})

export const clearScreen = () => {
    process.stdout.write(ansi.cursorTo(0,0) + ansi.clearViewport)
    process.stdout.write(WELCOME_MESSAGE);
}
const onRender = debounce(()=> {
    if(loader.isSpinning) loader.stop()
    process.stdout.write('\x1B[0J' + ansi.cursorSavePosition)
    notify.render()
    process.stdout.write(ansi.cursorRestorePosition)
}, 150)
function onKeyPress(this: any, key: Key): void {
    if (key.ctrl && key.name === 'q') {
        notify.pop()
        this.render()
    }
}
export async function askChapterLang(chapter: Chapter) {
    const avalibleTranslations = Object.keys(chapter.translations); //as ChapterLangStruct[]
    let lang = null
    if (chapter.translation_count === 1) {
        return avalibleTranslations[0]
    } else {
        const choices = avalibleTranslations.map((key): Choice => {
            const literalString = configuration.lang_iso[key as LangIso] ?? key
            return {
                title: literalString,
                value: key
            }
        })
        const sectionPrompt = SectionPrompt({title: configuration.select_lang_title, choices})
        const targetLang = await prompts(sectionPrompt);
        if (!targetLang?.target) return null;
        lang = targetLang.target;
    }
    return lang;
}


export const voidPrompt = (message: string): PromptObject<'void'> => {
    return {
        type: 'invisible',
        name: 'void',
        message: `${message}\n${others.back_esc}`
    }
}
export const confirmPrompt = async (message: string) => {
  const opt = await prompts({
        type: 'confirm',
        name: 'confirm',
        message: message,
    } 
  )
  if (!opt.confirm) return false;
  return true
}
const OptionsFactory = () => {
    return {
        read: {
            title: chapter_access_options.read.title,
            description: chapter_access_options.read.desc,
            value: SignalsCodes.read_chapter
        },
        download: {
            title: chapter_access_options.download.title,
            description: chapter_access_options.download.desc,
            value: SignalsCodes.download_chapter,
        },
        resume_read: {
            title: chapter_access_options.resume_read.title,
            value: SignalsCodes.resume_read,
        },
        suscribe: {
            title: chapter_access_options.suscribe.title,
            value: SignalsCodes.suscribe_manga,
        },
        getChapters: {
            title: chapter_access_options.get_chapters.title,
            value: SignalsCodes.get_chapters_list
        },
        exit: {
            title: chapter_access_options.exit.title,
            value: SignalsCodes.exit
        },
        prevoius_chapter: {
            title: chapter_access_options.prev_ch.title,
            value: SignalsCodes.previous_chapter
        },
        next_chapter: {
            title: chapter_access_options.next_ch.title,
            value: SignalsCodes.next_chapter
        },
        cfg_server: {
            title: configuration.options.client,
            value: ConfigurationOptions.Server,
        },
        cfg_search: {
            title: "Search",
            value: ConfigurationOptions.Search,
        },
        cfg_language: {
            title: configuration.options.lang_ui,
            value: ConfigurationOptions.language,
        },
        cfg_download: {
            title: "Downloads",
            value: ConfigurationOptions.downloads,
        },
        cfg_accouts: {
            title: configuration.options.accouts,
            value: ConfigurationOptions.accout,
        },
        cfg_restores: {
            title: configuration.options.restore,
            value: ConfigurationOptions.restoreDefault,
        },
        cfg_reader: {
            title: configuration.options.reader,
            value: ConfigurationOptions.reader
        },
        cfg_history: {
            title: configuration.options.history,
            value: ConfigurationOptions.history
        },
        cfg_history_delete: {
            title: list.delete,
            value: SignalsCodes.delete_from_history,
            description: ''
        },
        accout_see: {
            title: configuration.accouts.profile,
            value: SignalsCodes.see_profile
        },
        accout_logout: {
            title: configuration.accouts.logout,
            value: SignalsCodes.logout_accout
        },
        list_add: {
            title: list.add,
            value: SignalsCodes.list_add
        },
        list_remove: {
            title: list.remove,
            value: SignalsCodes.list_remove
        },
        list_sync: {
            title: list.sync,
            description: list.sync_desc,
            value: SignalsCodes.list_sync
        },
        list_delete: {
            title: list.delete,
            value: SignalsCodes.list_delete,
            description: 'Delete this list'
        },
        list_create: {
            title: list.create,
            value: SignalsCodes.list_create
        },
        list_conf: {
            title: list.conf,
            value: SignalsCodes.list_conf
        },
        list_create_name: {
            title: list.name,
            value: SignalsCodes.list_create_name
        },
        list_create_visibility: {
            title: list.create_visibility,
            value: SignalsCodes.list_create_visibility
        },
        cancel: {
            title: generics_words.cancel,
            value: SignalsCodes.exit
        },
      provider_update: {
        title: generics_words.update,
        value: SignalsCodes.provider_update
      },
      provider_uninstall: {
        title: generics_words.uninstall,
        value: SignalsCodes.provider_uninstall
      }
    }
}
type SelectMode = 'autocomplete' | 'select'
export interface SectionPromptProps  {
    title: string
    hint?: string
    choices: Choice[]
    choiceIndex?: number,
    type?: SelectMode,
    onMove?: (v:any)=>void,
    onWINCH?: ()=>void,
    onPrender?: ()=>void
    wsz?: {width: number}
}

export const SectionPrompt = (props: SectionPromptProps): PromptObject<'target'> => {
    //clearScreen()
    return {
        type: props.type || 'select',
        name: 'target',
        hint: props.hint,
        wsz: props.wsz,
        initial: props.choiceIndex || 0,
        message: chalk.bgHex(PRIMARY_COLOR)(` ${props.title} `),
        choices: props.choices,
        onMove: props.onMove,
        onPrender(){
            process.stdout.write(ansi.clearViewport + WELCOME_MESSAGE);
            if(props.onPrender)
                props.onPrender()
        },
        onWINCH: props.onWINCH,
        onKeyPress,
        onRender,
        clearFirst: true,
        async suggest(input: string, choices) {
            const filter: { index: number, factor: number }[] = []
            choices.forEach((choice, index) => {
                const title = choice.title
                if (input.length > 0) {
                    const hasProbability = fuzzyMatch(input, title)
                    if (hasProbability >= 75) {
                        filter.push({
                            factor: hasProbability,
                            index: index
                        })
                    }
                }
                else {
                    filter.push({
                        factor: 0,
                        index: index
                    })
                }
            })
            return filter.sort((a, b) => b.factor - a.factor).map((e) => choices[e.index])
        },
        onClose: () => {
        }
    }
}
// [Principal Sections]
export const mainPrompt = (): PromptObject<'target'> => {
    //TODO: i18n
    const choices: Choice[] = [
        { title: main_sections.search.title, value: SignalsCodes.search_section },
        { title: main_sections.popular.title, value: SignalsCodes.popular_section },
        { title: main_sections.recent.title, value: SignalsCodes.lasted_section },
        { title: main_sections.history.title, value: SignalsCodes.history_section },
        { title: main_sections.my_list.title, value: SignalsCodes.user_list_section },
        { title: main_sections.config.title, value: SignalsCodes.configuration_section },
        { title: main_sections.exit.title, value: SignalsCodes.exit },
    ]
    return SectionPrompt({title: main_sections.main.title, choices})
}

export const searchPrompt = (): PromptObject<'query'> => {
    clearScreen()
    return {
        type: 'text',
        name: 'query',
        message: chalk.bgHex(PRIMARY_COLOR)(` ${main_sections.search.title} `),
    }
}

export const configurationPrompt = () => {
    const $ = OptionsFactory()
    const choices = [
        $.cfg_server,
        $.cfg_language,
        $.cfg_reader,
        $.cfg_history,
        $.cfg_accouts,
        $.exit
    ]
    return SectionPrompt({title: main_sections.config.title, choices})
}
export const languagePrompt = (hint: string = 'es', index: number) => {
    const avalibleLanguages = Object.keys(LANGUAGE_REGISTER)
    // const currentLang = instance.getLanguageInterface()
    const isoDictionary = configuration.lang_iso
    const langChoice: Choice[] = avalibleLanguages.map((iso, index): Choice => {
        const isoStr = iso as keyof typeof isoDictionary
        const literalIso = isoDictionary[isoStr]
        return {
            title: literalIso,
            value: {
                index: String(index),
                lang: iso
            }
        }
    })
    return SectionPrompt({ 
        title: configuration.options["lang_ui"],
        choices: langChoice, 
        hint: `current: ${hint}`, 
        choiceIndex: index
    })
}
export const basicChapterOptions = () => {
    const $ = OptionsFactory()
    return SectionPrompt({
        title: configuration.options_title,
        choices: [
            $.read,
            $.download,
            $.list_add,
            //ChapterAccessOptions.suscribe,
            $.exit,
        ]
    })
}
export const historyOptionsPropmts = (title: string) => {
    const $ = OptionsFactory()
    return SectionPrompt({
        title: configuration.options_title,
        hint: title,
        choices: [
            $.resume_read,
            $.getChapters,
            $.list_add,
            $.download,
            $.cfg_history_delete,
            //ChapterAccessOptions.suscribe,
            $.exit,
        ],
    })
}
export const popularMangaSelectOptions = (title: string) => {
    const $ = OptionsFactory()
    return SectionPrompt({
        title: configuration.options_title,
        hint: title,
        choices: [
            $.read,
            //    $.getChapters,
            $.list_add,
            $.download,
            $.exit,
        ],
    })
}
export const listRecordSelectOptions = (title: string) => {
    const $ = OptionsFactory()
    return SectionPrompt({
        title: configuration.options_title,
        hint: title,
        choices: [
            $.resume_read,
            $.getChapters,
            $.list_add,
            $.list_remove,
            $.exit,
        ]
    })
}
export const terminalReaderChapterOptions = () => {
    let $ = OptionsFactory()
    return SectionPrompt({
        title: 'Options', //TODO: i18n
        choices: [
            $.prevoius_chapter,
            $.next_chapter,
            $.download,
            $.getChapters,
            $.list_add,
            $.exit,
        ]
    })
}
export const chapterListPrompt = (title: string, startIndex: number, choices: Choice[], customText = '') => {
    return SectionPrompt({title, choices, hint: `${generics_words.chapters}: ${choices.length} ${customText}`, choiceIndex: startIndex, type: 'autocomplete'})
}
export const downloadFormatOptions = () => {
    const avalibleDownloadFormats = Object.entries(DownloadFormat)
    const choices = avalibleDownloadFormats.map(([key, format]): Choice => {
        return {
            title: key,
            value: format
        }
    })
    return SectionPrompt({
        title: 'Select Format', //TODO: i18n
        type: 'autocomplete',
        choices, 
    })
}
export const accoutPrompt = () => {
    const accouts = instance.conf_session.getLoginData()
    const $ = OptionsFactory()
    const choices = Object.entries(accouts).map(([name, data]): Choice => {
        const userInfo = data.data?.Viewer ?? { name: 'error', id: -1 }
        const description = data.isAuth && data.data ? chalk.dim(chalk.blueBright(userInfo.name)) : 'not logged' //TODO: i18n
        return {
            title: name,
            description,
            value: data
        }
    })
    choices.push($.exit)
    return SectionPrompt({
        title: configuration.options.accouts,
        choices
    })
}
export const accoutOptionsPrompt = (trackerName: TrackerNames, userName: string) => {
    const $ = OptionsFactory()
    const choices = [
        // $.accout_see,
        $.accout_logout,
        $.exit
    ]
    return SectionPrompt({
        title: trackerName, 
        choices, 
        hint: userName
    })
}
export const readerConfigurationPrompt = () => {
    const { img_protocols, page_fit, page_preloading_strategy, reader } = configuration
    const graphicsSupport = supportsTerminalGraphics.stdout


    const avalibleProtocols = Object.keys(graphicsSupport).filter((k) => {
        const key = k as keyof typeof graphicsSupport
        return graphicsSupport[key] === true
    })
        .map((e): Choice => {
            const key = e as keyof typeof img_protocols
            return {
                title: img_protocols[key].name,
                description: img_protocols[key].description,
                value: e,
            }
        })
    avalibleProtocols.push({
        title: img_protocols.ascii.name,
        value: 'ascii',
        description: img_protocols.ascii.description,
    },
        {
            title: generics_words.default,
            value: 'default'
        })

    type PromptObj = PromptObject<'value'>
    const prompt_graphicProtocol: PromptObj = {
        type: 'select',
        name: 'value',
        message: reader.graphic_protocol,
        choices: avalibleProtocols
    }
    const prompt_forceAscii: PromptObj = {
        type: 'toggle',
        name: 'value',
        message: reader.force_ascii
    }
    const prompt_alternativeBuffer: PromptObj = {
        type: 'toggle',
        name: 'value',
        message: reader.alternative_buffer
    }
    const prompt_enableImgPreloading: PromptObj = {
        type: 'toggle',
        name: 'value',
        message: reader.page_preloading
    }
    const prompt_imgPreloadingPolicy: PromptObj = {
        type: 'select',
        name: 'value',
        message: reader.page_preloading_strategy,
        choices: [
            {
                title: page_preloading_strategy.around.title,
                description: page_preloading_strategy.around.description,
                value: 'around'
            },
            {
                title: page_preloading_strategy.fill.title,
                description: page_preloading_strategy.fill.description,
                value: 'fill'
            },
            {
                title: page_preloading_strategy.forward.title,
                description: page_preloading_strategy.forward.description,
                value: 'forward'
            }
        ]
    }
    const prompt_imgFit: PromptObj = {
        type: 'select',
        name: 'value',
        message: reader.page_fit,
        choices: [
            {
                title: page_fit.contain.title,
                description: page_fit.contain.description,
                value: 'contain'
            }, {
                title: page_fit.fit.title,
                description: page_fit.fit.description,
                value: 'cover'
            }
        ]
    }
    const prompt_maxImagePreloading: PromptObj = {
        type: 'number',
        name: 'value',
        message: reader.page_max_preloading,
        max: 24
    }
    const prompt_maxRenderWidth: PromptObj = {
        type: 'number',
        name: 'value',
        message: reader.page_render_max_width,
        hint: others.max_render_width_hint,
        max: 8196
    }
    const setting = Object.fromEntries(
        Object.keys(instance.settings).map((key) => [key, key])
    ) as { [key in keyof Settings]: keyof Settings }
    const currentSettings = instance.settings
    const choices: Choice[] = [
        {
            title: prompt_graphicProtocol.message as string,
            description: currentSettings.reader_forceImgProtocol,
            value: {
                target: setting.reader_forceImgProtocol,
                prompt: prompt_graphicProtocol
            }
        },
        {
            title: prompt_forceAscii.message as string,
            description: strBool(currentSettings.reader_forceAscii),
            value: {
                target: setting.reader_forceAscii,
                prompt: prompt_forceAscii
            }
        }, {
            title: prompt_enableImgPreloading.message as string,
            description: strBool(currentSettings.reader_enableImgPreloading),
            value: {
                target: setting.reader_enableImgPreloading,
                prompt: prompt_enableImgPreloading
            }
        }, {
            title: prompt_imgPreloadingPolicy.message as string,
            description: currentSettings.reader_imgPreloadingStrategy,
            value: {
                target: setting.reader_imgPreloadingStrategy,
                prompt: prompt_imgPreloadingPolicy
            }
        }, {
            title: prompt_imgFit.message as string,
            description: currentSettings.reader_imgFit,
            value: {
                target: setting.reader_imgFit,
                prompt: prompt_imgFit
            }
        }, {
            title: prompt_maxImagePreloading.message as string,
            description: String(currentSettings.reader_maxImagePreloading),
            value: {
                target: setting.reader_maxImagePreloading,
                prompt: prompt_maxImagePreloading
            }
        }, {
            title: prompt_maxRenderWidth.message as string,
            description: String(currentSettings.reader_maxImgWidth),
            value: {
                target: setting.reader_maxImgWidth,
                prompt: prompt_maxRenderWidth
            }
        },{
            title: prompt_alternativeBuffer.message as string,
            description: strBool(currentSettings.reader_alternative_buffer),
            value: {
                target: setting.reader_alternative_buffer,
                prompt: prompt_alternativeBuffer
            }
        }, {
            title: chapter_access_options.exit.title,
            value: SignalsCodes.exit
        }
    ]
    return SectionPrompt({
        title: configuration.options.reader, 
        choices
    })
}
export interface ConfigurationSettingPrompt {
    target: keyof Settings
    prompt: PromptObject<'value'>
}

export const UserListPropmt = () => {
    const lists = UserLists.getAllUserList()
    const choices = lists.map((e): Choice =>({
        title: e.name,
        value: e
    }))
    choices.push({
        title: chalk.magenta('> '+list.create),
        value: SignalsCodes.list_create
    })
    if(choices.length > 1){
        const temp = choices[0]
        choices[0] = choices[choices.length-1]
        choices[choices.length-1] = temp
    }
    return SectionPrompt({title: main_sections.my_list.title, choices})
}

export const UserListEntriesPrompt = (ulist: UserlistsTable) => {
    const entries = UserLists.getUserListEntries(ulist.id)
    const choices = entries.map((e): Choice =>({
        title: e.title,
        description: e.alias,
        value: e
    }))
    choices.push({
        title: chalk.magenta('> '+list.edit),
        value: SignalsCodes.list_conf
    })
    if(choices.length > 1){
        const temp = choices[0]
        choices[0] = choices[choices.length-1]
        choices[choices.length-1] = temp
    }
    return SectionPrompt({
        title: `${main_sections.my_list.title} > ${ulist.name}`,
        choices})
}
export const addToUserListPrompt = async (mangainfo: MangaInfo) => {
    while(true){
        try{

            const listTarget = await prompts(UserListPropmt());
            if(!listTarget.target || listTarget.target === SignalsCodes.exit){
            break
        }
        if(listTarget.target === SignalsCodes.list_create){
            await createUserListPropmt()
            continue;
        }
        const listData = <UserlistsTable> listTarget.target 
        if(!UserLists.has(listData.id, mangainfo.src)){
            UserLists.addToList(listData.id, mangainfo, instance.settings.provider.name)
            Notify.pushMessage(`${mangainfo.title} ${others.added_to_list} ${listData.name}`,'', 'event')
        }else{
            Notify.pushMessage(err_messages.list_already_exist_entry, listData.name, 'message')
        }
        }catch(e){
            if(e instanceof Error)
                Notify.pushError(e)
        }
    }
}

const userListNamePrompt = async () => {
  let listName = ''
  let userLists = UserLists.getAllUserList()
  while(true){
      clearScreen()
      const askName = await prompts<'name'>({
          type: 'text',
          name: 'name',
          hint: list.list_name_hint,
          message: list.list_name,
          clearFirst: true,
          onKeyPress,
          onRender,
      })
      if(!askName.name) break
      const safeName = sanitize(askName.name).replaceAll('\'', '')
      if(safeName.length < 3){
          Notify.pushMessage(err_messages.list_name_length, '', 'error')
          continue;
      }
      const exists = userLists.findIndex((e)=> e.name === safeName)
      if(exists > -1){
          Notify.pushMessage(err_messages.list_exists)
          continue;
      }else{
          listName = safeName
          break
      }
  }
  return listName
}
export const togglePrompt = async (msg: string, opts: [string, string], initial: boolean) => {
  const opt = await prompts({
    type: 'toggle',
    name: 'target',
    message: msg,
    active: opts[1],
    inactive: opts[0],
    initial: initial,
    onKeyPress,
    onRender
  })
  if (opt.target === undefined) {
    return undefined
  }
  return {
    label: opt.target ? opts[1] : opts[0],
    value: opt.target
  }
}
export const createUserListPropmt = async () => {
    let visibility: 'public' | 'private' = 'public'
    let listName = await userListNamePrompt()
    if (listName.length < 2) return;
    while(true){
        const opt = await prompts<'visibility'>({
            type: 'toggle',
            name: 'visibility',
            active: 'public',
            inactive: 'private',
            message: 'Visibility',
            onKeyPress,
            onRender,
        })
        if(opt.visibility !== undefined){
            visibility = opt.visibility ? 'public' : 'private'
        }
        break
    }
    UserLists.createList(listName, visibility)
}

export const historyConfigurationPrompt = () => {
    const { history } = configuration
    const history_filter: PromptObject = {
        type: 'toggle',
        name: 'value',
        initial: instance.settings.history_filterByProvider,
        message: history.history_filter
    }
    const history_size: PromptObject = {
        type: 'number',
        name: 'value',
        min: 32,
        max: 4096,
        initial: instance.settings.history_maxSize,
        message: history.history_size
    }
    const history_groupByManga: PromptObject = {
        type: 'toggle',
        name: 'value',
        initial: instance.settings.history_groupByManga,
        message: others.group_reading_history
    }
    const history_enable: PromptObject = {
        type: 'toggle',
        name: 'value',
        initial: instance.settings.history_active,
        message: history.history_enable
    }
    const choices: Choice[] = [
        {
            title: history_filter.message as string,
            description: strBool(instance.settings.history_filterByProvider),
            value: {
                target: 'history_filterByProvider',
                prompt: history_filter
            } as ConfigurationSettingPrompt
        },
        {
            title: history_size.message as string,
            description: instance.settings.history_maxSize.toString(),
            value: {
                target: 'history_maxSize',
                prompt: history_size
            } as ConfigurationSettingPrompt
        },
        {
            title: history_groupByManga.message as string,
            description: strBool(instance.settings.history_groupByManga),
            value: {
                target: 'history_groupByManga',
                prompt: history_groupByManga
            } as ConfigurationSettingPrompt
        },
        {
            title: history_enable.message as string,
            description: strBool(instance.settings.history_active),
            value: {
                target: 'history_active',
                prompt: history_enable
            } as ConfigurationSettingPrompt
        },
        {
            title: chapter_access_options.exit.title,
            value: SignalsCodes.exit
        }
    ]
    return SectionPrompt({title: main_sections.history.title, choices})
}

export const UserlistConfigPrompt = async (ulist: UserlistsTable) => {
  const choices: Choice[] = [
    {
      title: list.name,
      value: SignalsCodes.list_create_name,
      description: list.list_name_update
    },
    {
      title: list.create_visibility,
      value: SignalsCodes.list_create_visibility,
      description: ulist.visibility ? 'public' : 'private'
    },
    {
      title: list.sync,
      value: SignalsCodes.list_sync,
      description: list.sync_desc
    },
    {
      title: list.delete,
      value: SignalsCodes.list_delete,
      description: list.delete_dec
    },
    {
      title: main_sections.exit.title,
      value: SignalsCodes.exit
    }
    ]
  let loop = true
  while (loop) {
    const options = await prompts( 
        SectionPrompt({
            title: `${main_sections.my_list.title} > ${ulist.name} > ${generics_words.settings}`, 
            choices, 
            hint: 'Options'
        }))
    if (!options.target) {
      break;
    }
    switch (options.target) {
      case SignalsCodes.list_create_name: {
        const newListName = await userListNamePrompt()
        if (newListName.length > 2) {
          UserLists.updateUserList(ulist.id, newListName, ulist.visibility)
          Notify.pushMessage(`${others.the_list} ${ulist.name} ${others.has_been} ${others.renamed_to} ${newListName}`, '', 'event')
          ulist.name = newListName
        }
        break
      }
      case SignalsCodes.list_create_visibility: {
        const visibility = await togglePrompt(list.list_visibility, ['private', 'public'], ulist.visibility === 'public')
        if(visibility){
            //@ts-ignore
            UserLists.updateUserList(ulist.id, ulist.name, visibility.label)
            //@ts-ignore
            ulist.visibility = visibility.label
            choices[1].description = visibility.label
            Notify.pushMessage(`${others.the_visibility_of_list} ${ulist.name} ${others.has_changed_to} ${visibility.label}`, '', 'event')
        }
        break
      }
      case SignalsCodes.list_delete: {
        const confirmation = await confirmPrompt(others.confirm_question)
        if(confirmation){
            UserLists.deleteList(ulist.id)
            Notify.pushMessage(`${others.the_list} ${ulist.name} ${others.has_been} ${others.deleted}`)
            loop = false;
        }
        break
      }
    }
  }
}
export async function providerListManagment() {
  const mng = await providerManager.getInstance();
  const $ = OptionsFactory();
  const versionMap = await mng.getAvalibleUpdate()
  while (true) {
    const installed = mng.getInstalled() || [];
    const providersChoices: Choice[] = installed.map((e) => {
      const hasUpdate = versionMap?.get(e.name)
      return {
      title: e.name,
      description: hasUpdate ? chalk.green(`${others.update_avalible} - ${versionMap!.get(e.name)!}`) : e.version,
      value: e,
    }
  });
    providersChoices.push($.exit);
    const providerSelect = await prompts(
      SectionPrompt({title: generics_words.managment, choices: providersChoices}),
    );
    if (!providerSelect.target || providerSelect.target === SignalsCodes.exit) break;
    const targetProvider = <Provider>providerSelect.target;
    while (true) {
      const action = await prompts(
        SectionPrompt({
            title: sectionTitle(targetProvider.name),
            choices: [$.provider_update, $.provider_uninstall, $.exit],
            hint: targetProvider.version,
        })
      );
      try {
        if (!action.target || action.target === $.exit) break;
        else if (action.target === $.provider_update.value) {
          await mng.updateProvider(targetProvider);
        } else if (action.target === $.provider_uninstall.value) {
          mng.removeProvider(targetProvider.name);
          Notify.pushMessage(
            `${targetProvider.name} ${others.has_been} ${others.uninstalled}`,
            "",
            "event",
          );
          break;
        }
      } catch (e) {
        if (e instanceof Error) Notify.pushError(e);
      }
    }
  }
}
export async function providerRepositoryPrompt() {
  while (true) {
    try{
        const mng = await providerManager.getInstance()
        const conf = await Configuration.getInstance()
        const {configuration} = await conf.getLanguageInterface()
        const regist = await mng.getRegistry()
        if(!regist) throw new Error(err_messages.provider_registy)
        const installed = mng.getInstalled()
        const updateMap = await mng.getAvalibleUpdate()
        const githubBase = 'https://github.com/'
        const choices: Choice[] = regist.providers.map(e => {
        const isInstalled = installed.some(c => c.name === e.name)
        const needUpdate = updateMap && updateMap.has(e.name)
        const desc = chalk.green(needUpdate ? ` - ${others.update_avalible} - ${e.version}` : isInstalled ? ` - ${others.installed}` : '')
        const languages = e.languages.map((e)=>{
            if(e === 'mu') return 'multi'
            else if(configuration.lang_iso[e as LangIso]) return configuration.lang_iso[e as LangIso]
            else e
        })
        return {
          title: e.name + desc,
          value: e,
          description:
            `${generics_words.version}: ${e.version}\n\t` +
            `${configuration.need_browser}: ${e.need_browser ? configuration.yes : configuration.no}\n\t`+
            `${generics_words.language}: ${languages.join(", ")}\n\t` +
            `${generics_words.status}: ${e.status}\n\t` +
            (supportsHyperlinks.stdout
              ? `${generics_words.author}: ${ansi.link(e.author.name, githubBase + e.author.github)}`
              : `${generics_words.author}: ${e.author.name}\tgithub: ${githubBase + e.author.github}`)
        }
      })
      const prompt = await prompts(SectionPrompt({title: regist.name, choices, hint: regist.version}))
      if( prompt.target ){
        const data = <Provider> prompt.target
          if (!loader.isSpinning)
              loader.start(loading_states.default_loading + '...')
          await mng.downloadProvider(data)
          if (loader.isSpinning)
              loader.stop()
        Notify.pushMessage(`${data.name} ${others.has_been} ${others.installed}`, '', 'event')
      } else break
    }catch(e){
      if(e instanceof Error){
        Notify.pushError(e)
      }
    }
  }
}