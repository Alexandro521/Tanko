import prompts, { type Choice, type PromptObject } from "@alex_521/prompts";
import { Configuration } from "../functions/configuration.ts";

import {
  accoutOptionsPrompt,
  accoutPrompt,
  configurationPrompt,
  historyConfigurationPrompt,
  languagePrompt,
  readerConfigurationPrompt,
  providerRepositoryPrompt,
  type ConfigurationSettingPrompt,
  providerListManagment,
  SectionPrompt,
} from "./prompts.js";
import { ConfigurationOptions, SignalsCodes } from "../types/enum.ts";
import type {Settings, TrackerProps } from "../types/types.ts";
import { providerManager } from "../functions/providers.ts";

import chalk from "chalk";
import { Notify } from "../functions/notify.ts";


export async function configurationTui() {
  const configuration = await Configuration.getInstance();
  let settings = configuration.settings;
  let whileStatus = true

  while (true) {
    const prompt = await prompts(configurationPrompt());
    if (!prompt.target || prompt.target === SignalsCodes.exit) {
      break;
    }
    switch (prompt.target) {
      case ConfigurationOptions.Server:
        await providerConfigurationTui();
        break
      case ConfigurationOptions.language:
        let memoryChoicePosition = 0;
        while (true) {
          const langSelect = await prompts(languagePrompt(settings.languageISO, memoryChoicePosition));
          if (langSelect.target) {
            memoryChoicePosition = Number(langSelect.target.index)
            await configuration.setLanguage(langSelect.target.lang)
            settings = configuration.settings
          } else break
        }
        break
      case ConfigurationOptions.accout:
        await sessionConfigurationTui()
        break
      case ConfigurationOptions.restoreDefault:
        whileStatus = false
        break
      case ConfigurationOptions.reader:
        await readerConfigurationTui()
        break
      case ConfigurationOptions.history:
        await historyConfigurationTui()
        break
    }
  }
}
async function providerConfigurationTui() {
  try{
  const cfg = await Configuration.getInstance()
  const {provider} = await cfg.getLanguageInterface()
  const mng = await providerManager.getInstance()
  const configInstance = await Configuration.getInstance()
  const languageInterface = await configInstance.getLanguageInterface()
  const { configuration: localizedConfig } = languageInterface
  while (true) {
    const providers = mng.getInstalled()
    const serverChoices: Choice[] = [
      {
        title: chalk.magenta(provider.get),
        value: SignalsCodes.get_providers_option,
        description: provider.get_dec
      },
      {
        title: chalk.magenta(provider.management),
        value: SignalsCodes.manage_provider_list,
      }
    ]
    providers.forEach(e => {
      serverChoices.push({
        title: e.name,
        description: `${localizedConfig.need_browser} ${e.need_browser ? localizedConfig.yes : localizedConfig.no}`,
        value: e,
      })
    })
    const providerChoice = await prompts(SectionPrompt({
      title: localizedConfig.server_title, 
      choices: serverChoices, 
      hint: `current: ${configInstance.conf_provider.settings?.name || 'none'}`}
    ))
    if (!providerChoice.target || providerChoice.target === SignalsCodes.exit ) break;
    else if(providerChoice.target === SignalsCodes.get_providers_option){
      await providerRepositoryPrompt()
    } else if (providerChoice.target === SignalsCodes.manage_provider_list) {
      await providerListManagment()
    } else {
      Notify.pushMessage(providerChoice.target.name || 'undef')
      await configInstance.conf_provider.setProviderByName(providerChoice.target.name)
    }
  }
}catch(e){
  if(e instanceof Error){
    Notify.pushError(e)
  }
}
}

async function sessionConfigurationTui() {
const confInstance = await Configuration.getInstance();
  let whileStatus = true
  while(whileStatus){
    const prompt = await prompts(accoutPrompt())
    if(!prompt.target || prompt.target === SignalsCodes.exit) {
      whileStatus = false
      break
    }
    const log = prompt.target as TrackerProps
    const tracker = log.instance
    if(!log.isAuth || !log.data) {
      await log.instance.loginTui()
      await confInstance.conf_session.login(tracker.trackerName)
      continue
    }
    const userInfo = log.data.Viewer ?? {name: 'error', id: -1}
    const accoutOption = await prompts(accoutOptionsPrompt(tracker.trackerName, userInfo.name))
    if(!accoutOption.target || accoutOption.target === SignalsCodes.exit){
      continue
    }
    switch(accoutOption.target){
      case SignalsCodes.logout_accout:
        await confInstance.conf_session.logout(tracker.trackerName)
        break
      case SignalsCodes.see_profile:
        break
    }
  }
}
async function readerConfigurationTui(){
  const confInstance = await Configuration.getInstance()
  while(true){
    const prompt = await prompts(readerConfigurationPrompt())
    const target = prompt?.target as SignalsCodes | {
      target: keyof Settings,
      prompt: PromptObject<'value'>
    } | undefined
    if(target && typeof target === 'object'){
      const settingKey = target.target
      type ValueOf = keyof Settings
      const subPrompt = await prompts(target.prompt)
      if ((subPrompt.value || target.prompt.type === 'toggle') && subPrompt.value !== SignalsCodes.exit) {
        const value = subPrompt.value as ValueOf
        (confInstance.settings[settingKey] as ValueOf) = value
        confInstance.emit('atomicupdate', settingKey)
      }
    }
    else
      break
  }
}
async function historyConfigurationTui(){
  const confInstance = await Configuration.getInstance()
  while(true){
    const prompt = await prompts(historyConfigurationPrompt())
    const target = prompt?.target as ConfigurationSettingPrompt | SignalsCodes.exit | undefined
    if(typeof target === 'object'){
      const settingPrompt = await prompts(target.prompt)
      if(typeof settingPrompt.value !== 'undefined' ){
        (confInstance.settings[target.target] as any) = settingPrompt.value
        confInstance.emit('atomicupdate', target.target)
      }
    }else
      break
  }
}