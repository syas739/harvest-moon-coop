/* Cheats (the launcher's Cheats page, [cheats] in the ini), applied at the start of each farm tick
 * (entry of 800C162C, before farmer 2's part). Also things given back once (give_back): what a bug
 * lost, listed in the save folder's devolver-itens.txt.
 * The cheats:
 *   - cheat_money N: on the farm for the first time since the game started, the money is N (once:
 *     then it goes up and down as usual);
 *   - cheat_stamina: the farmers never tire (stamina full, no tiredness: no fainting);
 *   - cheat_clock: the clock stands still (sleeping, fainting and events still set the time);
 *   - cheat_bag: the biggest rucksack (8 places);
 *   - cheat_items: lumber, fodder, fish food and chicken feed at 999;
 *   - cheat_tools: the five tools' levels at their most (both farmers).
 * They change what the game does: recordings keep them (also when changed with F5, which opens the
 * launcher's Cheats page: the ini is looked at twice a second) and the co-op host sends them (F5 is
 * off in co-op). */
#include "psx.h"
#include "psx_recomp.h"

#define PLAYER 0x80071A00u
#define STAMINA 0x12             /* halfwords: what is left, the most at +014, the tiredness at +016 */
#define STAMINA_MAX 0x14
#define TIRED 0x16
#define RUCKSACK 0x1E            /* 0, 1, 2: 2, 4, 8 places */
#define BIGGEST_RUCKSACK 2
#define MONEY 0x5C               /* the money shown (+048 is something else) */
#define MONEY_MOST 9999999        /* the game's most (GameShark "max gold": 0098967F) */
#define DAY 0x80070CF4u
#define HOUR 0x80070CF8u         /* halfwords: the hour, then the minute */
#define MINUTE 0x80070CFAu
#define TOOL_LEVELS 0x40       /* halfwords: sickle, hoe, axe, hammer, watering can (FFFF = the most) */
#define TOOLS 5
#define MATERIALS 0x80070D38u    /* halfwords: lumber, fodder, (+4 not this), fish food, chicken feed */
#define MATERIALS_MOST 999
#define TIME 0x80070D02u         /* the time itself, minutes since midnight: the hour and minute only show it */

static int money_done;           /* the money was set (once a run) */
static int give_done;            /* the things were given back (once a run) */
static int frozen;               /* the clock's time kept (cheat_clock) */
static uint16_t frozen_day, frozen_hour, frozen_minute, frozen_time;

/* changed while the game runs (the ini, or a recording's "cheats@FRAME=..."): new money is set at
 * the next farm tick */
void cheats_set(const int v[CHEATS]) {
    if (v[0] > 0 && v[0] != g_cfg.cheat_money) money_done = 0;
    if (!v[2]) frozen = 0;
    g_cfg.cheat_money = v[0];
    g_cfg.cheat_stamina = v[1];
    g_cfg.cheat_clock = v[2];
    g_cfg.cheat_bag = v[3];
    g_cfg.cheat_items = v[4];
    g_cfg.cheat_tools = v[5];
}

/* the time (80070D02) and the clock shown: stopping only the clock shown left the day going on
 * (shops closing, nightfall) */
static void clock_stands(void) {
    uint16_t day = (uint16_t)MEM_R16(DAY), now = (uint16_t)MEM_R16(TIME);
    /* the time's own step is a minute forward: anything else (a new day, a jump) is kept instead */
    if (!frozen || day != frozen_day || now < frozen_time || now > frozen_time + 1) {
        frozen = 1;
        frozen_day = day;
        frozen_time = now;
        frozen_hour = (uint16_t)MEM_R16(HOUR);
        frozen_minute = (uint16_t)MEM_R16(MINUTE);
        return;
    }
    MEM_W16(TIME, frozen_time);
    MEM_W16(HOUR, frozen_hour);
    MEM_W16(MINUTE, frozen_minute);
}

/* ---- things given back (g_cfg.give_*): "0064:1;0029:32" */
int give_parse(const char *s) {
    g_cfg.give_n = 0;
    while (s && *s && g_cfg.give_n < GIVE_MAX) {
        unsigned id, q;
        if (sscanf(s, "%x:%u", &id, &q) == 2 && id && id < 0x400 && q) {
            g_cfg.give_id[g_cfg.give_n] = (uint16_t)id;
            g_cfg.give_qty[g_cfg.give_n++] = (uint16_t)(q > 999 ? 999 : q);
        }
        s = strchr(s, ';');
        if (s) s++;
    }
    return g_cfg.give_n;
}

void give_format(char *out, size_t n) {
    size_t k = 0;
    out[0] = 0;
    for (int i = 0; i < g_cfg.give_n && k + 16 < n; i++)
        k += (size_t)snprintf(out + k, n - k, "%s%04X:%u", i ? ";" : "", g_cfg.give_id[i], g_cfg.give_qty[i]);
}

#define ITEM_TABLE 0x8006C858u   /* items, 40 bytes each, the storage flags at +018 (p2.c) */
#define STORE_FRIDGE 0x80070D42u
#define STORE_TOOLS 0x80070EC2u
#define STORE_ITEMS 0x80071042u  /* the cabinet */
#define STORE_PLACES 64

static uint32_t store_place(uint32_t st, uint16_t id) {    /* the same thing's place, else a free one */
    for (uint32_t p = st; p < st + STORE_PLACES * 6; p += 6)
        if (MEM_R16(p) == id) return p;
    for (uint32_t p = st; p < st + STORE_PLACES * 6; p += 6)
        if (!MEM_R16(p)) return p;
    return 0;
}

/* each thing into the storage the game keeps it in (the tool chest, the cabinet, the fridge: added
 * to the same thing there), else a free place of the player's rucksack (the basket: no storage takes
 * it), else any storage. Once, at the first farm tick (a game loaded), in the first machine; the
 * list's file is renamed then, so a save that day keeps them and the next start gives nothing */
static void give_back(void) {
    give_done = 1;
    for (int i = 0; i < g_cfg.give_n; i++) {
        uint16_t id = g_cfg.give_id[i], q = g_cfg.give_qty[i];
        uint32_t f = MEM_R32(MEM_R32(ITEM_TABLE) + (uint32_t)id * 40 + 0x18), p = 0;
        if (f & 0x10000000u) p = store_place(STORE_TOOLS, id);
        else if (f & 0x20000000u) p = store_place(STORE_ITEMS, id);
        else if (f & 0x40000000u) p = store_place(STORE_FRIDGE, id);
        if (!p) {
            int n = 2 << (MEM_R16(PLAYER + RUCKSACK) & 3);
            for (int k = 0; k < n && k < 8 && !p; k++)
                if (!MEM_R16(PLAYER + 0xC0 + (uint32_t)k * 6)) p = PLAYER + 0xC0 + (uint32_t)k * 6;
        }
        if (!p) p = store_place(STORE_ITEMS, 0xFFFF);
        if (!p) p = store_place(STORE_TOOLS, 0xFFFF);
        if (!p) { LOGW("give back: no place for %04X x%u", id, q); continue; }
        if (MEM_R16(p) == id) {
            uint32_t n = MEM_R16(p + 4) + (uint32_t)q;
            MEM_W16(p + 4, n > 999 ? 999 : n);
        } else {
            MEM_W16(p, id);
            MEM_W16(p + 2, 0);
            MEM_W16(p + 4, q);
        }
        LOGI("give back: %04X x%u at %08X", id, q, p);
    }
    if (g_cfg.give_path[0] && netplay_role() != 2) {
        char done[1200];
        snprintf(done, sizeof done, "%.*s.feito.txt", (int)(strlen(g_cfg.give_path) > 4 ? strlen(g_cfg.give_path) - 4 : 0), g_cfg.give_path);
        remove(done);
        if (rename(g_cfg.give_path, done) != 0) LOGW("give back: could not rename %s", g_cfg.give_path);
    }
}

void cheats_tick(void) {
    if (g_view2_run) return;    /* the second window's run: its RAM is thrown away */
    if (g_cfg.give_n && !give_done && !g_machine) give_back();
    if (g_cfg.cheat_money > 0 && !money_done)
        MEM_W32(PLAYER + MONEY, (uint32_t)(g_cfg.cheat_money > MONEY_MOST ? MONEY_MOST : g_cfg.cheat_money));
    money_done = 1;
    if (g_cfg.cheat_stamina) {
        MEM_W16(PLAYER + STAMINA, MEM_R16(PLAYER + STAMINA_MAX));
        MEM_W16(PLAYER + TIRED, 0);
    }
    if (g_cfg.cheat_bag) MEM_W16(PLAYER + RUCKSACK, BIGGEST_RUCKSACK);
    if (g_cfg.cheat_clock) clock_stands();
    if (g_cfg.cheat_items) {
        static const uint32_t at[] = { 0, 2, 6, 8 };
        for (int k = 0; k < 4; k++) MEM_W16(MATERIALS + at[k], MATERIALS_MOST);
    }
    if (g_cfg.cheat_tools)
        for (uint32_t k = 0; k < TOOLS; k++) MEM_W16(PLAYER + TOOL_LEVELS + k * 2, 0xFFFF);
    p2_cheats(g_cfg.cheat_stamina, g_cfg.cheat_bag, g_cfg.cheat_tools);
}

void cheats_machine(MachineAdd add) {
    add("money_done", &money_done, sizeof money_done);
    add("give_done", &give_done, sizeof give_done);
    add("frozen", &frozen, sizeof frozen);
    add("frozen_day", &frozen_day, sizeof frozen_day);
    add("frozen_hour", &frozen_hour, sizeof frozen_hour);
    add("frozen_minute", &frozen_minute, sizeof frozen_minute);
    add("frozen_time", &frozen_time, sizeof frozen_time);
}
