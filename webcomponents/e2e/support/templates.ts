/** Templates with what Handlebars 4.7.7 makes of them, for the old build and for the new one. */
export const TEMPLATE_CONTEXT = {
  config: {
    text: 'Tom & "Jerry" <b>',
    zero: 0,
    no: false,
    yes: true,
    nothing: null,
    empty: '',
    none: [],
    list: ['a', 'b', 'c'],
    'a key': 'spaced',
    index: 1,
    key: 'x',
    object: { x: 'one', y: 'two' },
    people: [
      { name: 'Ann', pets: [{ name: 'Rex' }, { name: 'Tom' }] },
      { name: 'Bob', pets: [] },
    ],
    if: 'named if',
    links: [],
  },
  type: 'home',
};

export const TEMPLATES: readonly (readonly [template: string, output: string])[] = [
  ['plain text', 'plain text'],
  ['{{config.text}}', 'Tom &amp; "Jerry" &lt;b&gt;'],
  ['{{{config.text}}}', 'Tom &amp; "Jerry" <b></b>'],
  ['{{&config.text}}', 'Tom &amp; "Jerry" <b></b>'],
  ['[{{config.zero}}|{{config.no}}|{{config.nothing}}|{{config.missing.deep}}]', '[0|false||]'],
  ['{{config.list}} {{config.object}}', 'a,b,c [object Object]'],
  ['{{config.list.length}} {{config.list.[1]}} {{config.[a key]}} {{config/key}}', '3 b spaced x'],
  ['{{! gone }}{{!-- {{gone}} --}}left', 'left'],
  ['{{#if config.yes}}yes{{else}}no{{/if}}', 'yes'],
  ['{{#if config.none}}yes{{else if config.zero}}zero{{else}}no{{/if}}', 'no'],
  [
    '{{#if config.zero includeZero=true}}zero{{/if}}{{#unless config.empty}}empty{{/unless}}',
    'zeroempty',
  ],
  ['{{#each config.list}}{{@index}}{{this}}{{#unless @last}},{{/unless}}{{/each}}', '0a,1b,2c'],
  ['{{#each config.object}}{{@key}}={{.}}{{#if @first}};{{/if}}{{/each}}', 'x=one;y=two'],
  ['{{#each config.none}}x{{else}}none{{/each}}', 'none'],
  ['{{#each config.missing}}x{{^}}none{{/each}}', 'none'],
  [
    '{{#each config.people}}{{name}}:{{#each pets}}{{../name}}/{{name}}@{{@../index}} {{/each}}{{/each}}',
    'Ann:Ann/Rex@0 Ann/Tom@0 Bob:',
  ],
  [
    '{{#each config.people as |person number|}}{{#each person.pets as |pet|}}{{number}}{{person.name}}{{pet.name}} {{/each}}{{/each}}',
    '0AnnRex 0AnnTom ',
  ],
  ['{{#with config.object}}{{x}}{{../config.key}}{{@root.config.key}}{{/with}}', 'onexx'],
  [
    '{{#with config.object as |it|}}{{it.y}}{{/with}}{{#with config.nothing}}x{{else}}-{{/with}}',
    'two-',
  ],
  ['{{#if config.yes}}{{#each config.list}}{{../config.key}}{{/each}}{{/if}}', 'xxx'],
  [
    '{{#config.people}}{{name}} {{/config.people}}{{#config.object}}{{y}}{{/config.object}}',
    'Ann Bob two',
  ],
  ['{{^config.none}}none{{/config.none}}{{#config.yes}}{{config.key}}{{/config.yes}}', 'nonex'],
  ['{{#each config.people}}{{#with this}}{{@index}}[{{@../index}}]{{/with}}{{/each}}', '0[]1[]'],
  [
    '{{#each config.list}}{{#each ../config.none}}{{else}}{{@index}}{{/each}}{{#each ../config.list}}{{@../index}}{{@index}} {{/each}}{{/each}}',
    '000 01 02 110 11 12 220 21 22 ',
  ],
  [
    '{{#each config.list as |key|}}{{key}}{{#with ../config.object as |key|}}{{key.x}}{{/with}} {{/each}}',
    'aone bone cone ',
  ],
  ['{{#each config.list as |if|}}{{#if this}}{{if}}{{/if}}{{/each}}', 'abc'],
  ['{{#config.object as |x|}}[{{x}}]{{/config.object}}', '[]'],
  ['{{#if config.no}}1{{else if config.zero}}2{{else if config.yes}}3{{else}}4{{/if}}', '3'],
  ['{{this.config.key}} {{./config.key}} {{#each config.list}}{{./this}}{{/each}}', 'x x abc'],
  ['{{config.list.[0]}} {{config.text.length}} {{lookup config.text 0}}', 'a 17 T'],
  ['{{lookup config.object config.key}} {{lookup config.list config.index}}', 'one b'],
  ['{{lookup (lookup config.people 0) "name"}} {{config.if}}', 'Ann named if'],
  ['{{#each config.list}}{{lookup ../config.list @index}}{{/each}}', 'abc'],
  ['a  {{~config.key~}}  b {{~#if config.yes~}} c {{~/if}} d', 'axbc d'],
  [
    '<ul>\n  {{#each config.list}}\n  <li>{{this}}</li>\n  {{/each}}\n</ul>',
    '<ul>\n  <li>a</li>\n  <li>b</li>\n  <li>c</li>\n</ul>',
  ],
  ['\\{{config.key}} {{"config"}}', '{{config.key}} [object Object]'],
  ['{{[$root].tabContext}} {{$root.tabContext}}', 'home home'],
  ['<p title="{{config.[a key]}}">x</p>', '<p title="spaced">x</p>'],
];

/** Templates that ask for what a value has from its prototype, which is nothing for a template. */
export const PROTOTYPES: readonly (readonly [template: string, output: string])[] = [
  [
    '[{{config.__proto__}}{{config.constructor}}{{config.constructor.name}}{{config.list.push}}]',
    '[]',
  ],
  [
    '[{{lookup config "constructor"}}{{lookup config "__proto__"}}{{lookup config.list "concat"}}]',
    '[]',
  ],
  [
    '{{#with config.object}}[{{../constructor}}{{../__proto__}}{{@root.constructor}}{{@root.toString}}]{{/with}}',
    '[]',
  ],
];
