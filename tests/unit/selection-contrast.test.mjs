import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const css=await readFile(new URL('../../src/renderer/css/style.css',import.meta.url),'utf8');
const luminance=hex=>{
    const [r,g,b]=[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16)/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
};
const ratio=(a,b)=>{const [low,high]=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (high+.05)/(low+.05);};

test('the selected control stands out from its panel and its unselected neighbours in every theme',()=>{
    let themes=0;
    for(const [,selector,body] of css.matchAll(/((?::root, )?\[data-theme="[\w-]+"\]\s*)\{([^}]*)\}/g)){
        const token=name=>body.match(new RegExp('--md-'+name+':\\s*(#[0-9a-f]{6})','i'))?.[1];
        const selected=token('secondary-container');if(!selected||!token('surface-container'))continue;
        themes++;
        for(const surface of ['surface-container','surface-container-high'])
            assert.ok(ratio(selected,token(surface))>=1.3,`${selector.trim()} ${surface}: ${ratio(selected,token(surface)).toFixed(2)}`);
        assert.ok(ratio(selected,token('on-secondary-container'))>=7,`${selector.trim()} label`);
    }
    assert.equal(themes,10);
});
