import { Catalog } from '@a2ui/web_core'
import {
  BASIC_FUNCTIONS,
  ButtonApi,
  CardApi,
  ColumnApi,
  DividerApi,
  IconApi,
  ListApi,
  RowApi,
  TextApi,
  TextFieldApi,
  basicCatalog
} from '@a2ui/web_core/catalogs/basic/v1'
import { createVueComponent } from '../types'
import Button from './A2uiButton.vue'
import Card from './A2uiCard.vue'
import Column from './A2uiColumn.vue'
import Divider from './A2uiDivider.vue'
import Icon from './A2uiIcon.vue'
import List from './A2uiList.vue'
import Row from './A2uiRow.vue'
import Text from './A2uiText.vue'
import TextField from './A2uiTextField.vue'

/**
 * The A2UI basic catalog (v1.0) rendered with Nuxt UI. It keeps the
 * standard basic catalog id, so agents written for the basic catalog match.
 *
 * Implemented: Text, Row, Column, List, Card, Button, Icon, Divider, TextField.
 * Not yet: Image, Video, AudioPlayer, Tabs, Modal, CheckBox, ChoicePicker,
 * Slider, DateTimeInput (the resolver reports them as unknown types).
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
    createVueComponent(TextFieldApi, TextField)
  ],
  BASIC_FUNCTIONS
)
