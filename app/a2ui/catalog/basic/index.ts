import { Catalog } from '@a2ui/web_core'
import {
  BASIC_FUNCTIONS,
  ButtonApi,
  CardApi,
  ColumnApi,
  DividerApi,
  IconApi,
  ImageApi,
  ListApi,
  ModalApi,
  RowApi,
  TabsApi,
  TextApi,
  TextFieldApi,
  VideoApi,
  basicCatalog
} from '@a2ui/web_core/catalogs/basic/v1'
import { createVueComponent } from '../types'
import Button from './A2uiButton.vue'
import Card from './A2uiCard.vue'
import Column from './A2uiColumn.vue'
import Divider from './A2uiDivider.vue'
import Icon from './A2uiIcon.vue'
import Image from './A2uiImage.vue'
import List from './A2uiList.vue'
import Modal from './A2uiModal.vue'
import Row from './A2uiRow.vue'
import Tabs from './A2uiTabs.vue'
import Text from './A2uiText.vue'
import TextField from './A2uiTextField.vue'
import Video from './A2uiVideo.vue'

/**
 * The A2UI basic catalog (v1.0) rendered with Nuxt UI. It keeps the
 * standard basic catalog id, so agents written for the basic catalog match.
 *
 * Implemented: Text, Row, Column, List, Card, Button, Icon, Divider,
 * TextField, Image, Video, Tabs, Modal. Image and Video load only http(s)
 * or site paths (see media.ts).
 * Not yet: AudioPlayer, CheckBox, ChoicePicker, Slider, DateTimeInput (the
 * resolver reports them as unknown types).
 */
export const nuxtUiBasicCatalog = new Catalog(
  basicCatalog.id,
  '1.0',
  [
    createVueComponent(TextApi, Text),
    createVueComponent(RowApi, Row),
    createVueComponent(ColumnApi, Column),
    createVueComponent(ListApi, List),
    createVueComponent(CardApi, Card),
    createVueComponent(ButtonApi, Button),
    createVueComponent(IconApi, Icon),
    createVueComponent(DividerApi, Divider),
    createVueComponent(TextFieldApi, TextField),
    createVueComponent(ImageApi, Image),
    createVueComponent(VideoApi, Video),
    createVueComponent(TabsApi, Tabs),
    createVueComponent(ModalApi, Modal)
  ],
  BASIC_FUNCTIONS
)
