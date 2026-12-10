// Item catalogue, ready sets and item-library helpers, ported from the original.
import { db } from "../store/db.js";
import { UNITS } from "./core.js";

export const CAT=`
#Site and demolition
Site measurement and layout marking|lot|Detailed site measurement;Marking of partitions, services and furniture
Floor protection sheets|sqft|Protect existing flooring during works
Removal of existing partition|sqft|Careful dismantling;Stacking and debris removal
Removal of existing false ceiling|sqft|Dismantling of ceiling and framing;Debris removal
Removal of floor or wall tiles|sqft|Hacking of existing tiles;Surface made ready for new work
Debris clearing and disposal|lot|Collection, loading and disposal of site debris
Scaffolding charges|lot|Erection and removal of scaffolding
#Civil and masonry
Brick wall 4.5 inch|sqft|Brickwork in cement mortar
AAC block wall|sqft|AAC blockwork with block jointing mortar
Wall plastering|sqft|Cement mortar plastering;Level and finish ready for putty
Floor tile laying|sqft|Tile laying with mortar or adhesive and grouting;Tile cost as selected
Wall tile laying|sqft|Wall tile fixing with adhesive and grouting
Granite counter with edge polish|rft|Granite slab, cutting, edge moulding and fixing
Quartz counter top|rft|Quartz slab supply, cutting and fixing
Waterproofing treatment|sqft|Surface preparation and waterproofing coats;Water test
Core cutting|nos|Core cutting for pipes or ducting
#False ceiling
Gypsum board false ceiling|sqft|GI framework with gypsum board;Joint finishing
Grid ceiling 2x2|sqft|T-grid framework with 2x2 tiles
Cement board ceiling for wet areas|sqft|Moisture resistant board on GI framework
Cove ceiling with light groove|rft|Cove detail for concealed strip light
Wooden rafter ceiling|sqft|Rafters in approved laminate or veneer finish
PVC panel ceiling|sqft|PVC panels on framework
Curtain pelmet|rft|Pelmet box in ceiling or plywood
#Partitions and glass
Gypsum partition both sides|sqft|GI stud frame with gypsum board on both sides
Toughened glass partition 12mm|sqft|12mm toughened glass with fittings
Aluminium framed glass partition|sqft|Aluminium sections with glass infill
Toughened glass door with floor spring|nos|12mm glass door, floor spring, handle and lock
Aluminium sliding window|sqft|Aluminium sliding window with glass and mesh option
#Doors
Main door in teak finish|nos|Door shutter, frame and polish;Hardware as approved
Flush door with laminate|nos|Flush door, laminate finish, hinges, handle and lock
Bathroom WPC door|nos|Water resistant door with frame and hardware
Pooja door with jali design|sqft|Designer shutter with CNC or glass detail
Safety grill door|sqft|MS grill door with primer and paint
#Modular kitchen
Kitchen base units|sqft|Plywood carcass with approved shutter finish;Soft close hardware
Kitchen wall units|sqft|Wall cabinets with approved shutter finish
Kitchen loft units|sqft|Loft cabinets above wall units
Tall pantry unit|sqft|Full height storage with shelves
Cutlery tray drawer|nos|Drawer with cutlery organiser
Tandem drawer|nos|Soft close tandem drawer
Bottle pull out|nos|Pull out basket for bottles and condiments
Corner carousel unit|nos|Corner accessory for easy access
Wicker or wire basket|nos|Pull out basket
Under sink unit with tray|nos|Water resistant sink cabinet
Kitchen backsplash tile or glass|sqft|Dado tiling or back painted glass
Chimney and hob installation|nos|Fixing and ducting for client supplied appliances
Breakfast counter|rft|Counter with support and approved finish
#Wardrobes and storage
Sliding wardrobe|sqft|Plywood carcass with sliding shutters and fittings
Openable wardrobe|sqft|Plywood carcass with hinged shutters
Wardrobe loft|sqft|Loft storage above wardrobe
Walk-in wardrobe|sqft|Open shelving, hanging and drawers
Dresser unit with mirror|nos|Dressing unit with mirror and drawers
Shoe rack|sqft|Ventilated shoe storage
Crockery unit|sqft|Display and storage with glass shutters
Storage cabinet|sqft|Closed storage in approved finish
#Living and dining
TV unit with back panel|sqft|Base storage and wall panelling
Wall panelling in laminate or veneer|sqft|Plywood backing with approved finish
Fluted panel wall|sqft|Fluted panels with edge trims
Foyer console unit|nos|Console with drawer or shutter
Room divider with jali|sqft|CNC or wooden slat divider
Display ledge or shelf|rft|Floating shelf with concealed support
Dining table|nos|Custom table in approved top and base
Pooja unit|nos|Pooja cabinet with drawer and shutter
#Bedroom and study
King size cot with storage|nos|Plywood cot with box or hydraulic storage
Queen size cot with storage|nos|Plywood cot with storage
Upholstered headboard|sqft|Cushioned headboard in selected fabric
Bedside table|nos|Side table with drawer
Study table with shelves|nos|Study unit with drawer and overhead shelf
Bunk bed|nos|Two tier bed with ladder and guard rail
#Office and commercial
Reception table|nos|Custom reception counter with front branding panel
Manager cabin table|nos|Executive table with side storage
Workstation with partition screen|nos|Modular workstation with wire manager
Conference table|nos|Conference table with power box provision
File storage unit|sqft|Lockable file cabinets
Cash counter|rft|Counter with drawers and lock
Product display rack|sqft|Display shelving with optional lighting
Pantry counter with storage|rft|Counter, sink cut out and base cabinets
Office chair supply|nos|Chair as per approved model
#Electrical
Light point wiring|nos|Wiring, switch and casing or concealed conduit
Fan point wiring|nos|Wiring with switch and regulator provision
5A socket point|nos|Wiring with socket and switch
15A power point|nos|Dedicated power point for heavy appliances
AC power point with MCB|nos|Dedicated wiring and MCB
Distribution board with MCBs|nos|DB supply, fixing and termination
LED panel or downlight fixing|nos|Supply and fixing of approved light
LED strip light with driver|rft|Strip, profile and driver
Hanging or decorative light fixing|nos|Fixing of client supplied fitting
LAN or data point|nos|Cabling and faceplate
TV point|nos|TV and HDMI conduit with socket
CCTV cabling point|nos|Cabling for camera point
#Plumbing and bathroom
CPVC water line point|nos|Inlet piping and fittings
Drainage line point|nos|PVC waste line with trap
WC installation|nos|Fixing of closet and connections
Wash basin installation|nos|Basin, waste coupling and connections
CP fittings installation|lot|Fixing of taps, shower and accessories
Vanity unit|sqft|Water resistant cabinet below basin
Shower glass partition|sqft|Toughened glass with fittings
Mirror with LED backlight|nos|Mirror with concealed light
#Painting and wall finishes
Wall putty and primer|sqft|Two coats putty, sanding and primer
Interior emulsion paint|sqft|Primer touch up and two coats emulsion
Premium washable emulsion|sqft|Premium washable finish
Exterior weatherproof paint|sqft|Primer and two coats exterior paint
Texture paint feature wall|sqft|Textured finish as per selected design
Wallpaper supply and fixing|sqft|Surface preparation and wallpaper
PU polish on wood|sqft|Sanding, sealer and PU coats
Enamel paint on grills|sqft|Primer and enamel coats
Stone or brick cladding|sqft|Cladding with adhesive
#Flooring
Vinyl plank flooring|sqft|Levelling and vinyl planks
Wooden laminate flooring|sqft|Underlay and laminate planks with skirting
Carpet tile flooring|sqft|Carpet tiles with adhesive
Artificial grass|sqft|Turf supply and fixing
Skirting|rft|Skirting to match flooring
Epoxy flooring|sqft|Surface grinding and epoxy coats
#Signage and branding
ACP front elevation cladding|sqft|ACP sheet on MS framework
Acrylic LED letter signage|sqft|3D letters with LED and wiring
Flex signage board|sqft|MS frame with printed flex
Vinyl wall graphics|sqft|Printed vinyl as per approved artwork
Name board|nos|Designed name plate
#Furnishing and appliances
Roller or zebra blinds|sqft|Blinds with mechanism
Curtains with track|rft|Stitching, track and fixing
Sofa|nos|Sofa as per approved design and fabric
Mosquito mesh|sqft|Mesh frame for windows
#Services and finishing
3D design and drawings|lot|Concept, 3D views and working drawings
Project supervision|lot|Site supervision and coordination
Transportation and loading|lot|Material transport and handling
Deep cleaning|lot|Final cleaning before handover
#Modular kitchen
Corner magic unit pull out|nos|Corner pull out with soft close
Lift-up shutter fitting|nos|Hydraulic or lift-up mechanism for wall unit
Glass shutter with aluminium profile|sqft|Profile shutter with selected glass
Rolling shutter unit|nos|Appliance garage with roller shutter
Microwave and oven tall unit|nos|Tall unit with appliance niches
Built-in refrigerator panelling|sqft|Side and top panels around refrigerator
Plate rack pull out|nos|Pull out for plates
Cup and saucer pull out|nos|Pull out for cups
Grain trolley|nos|Pull out storage for grains
Detergent holder|nos|Under sink holder
Pull out waste bin|nos|Concealed waste bin
Kitchen skirting|rft|Waterproof skirting below base units
Profile handle or gola channel|rft|Handleless profile for shutters
Under cabinet light|rft|LED light below wall units
Island counter unit|sqft|Island carcass with finish on all visible sides
Kitchen sink supply and fixing|nos|Sink, waste coupling and connections
Utility area cabinet|sqft|Water resistant storage for utility
#Wardrobes and storage
Wardrobe internal drawer|nos|Drawer with soft close channel
Pull out trouser rack|nos|Wardrobe accessory
Tie and belt organiser|nos|Wardrobe accessory
Pull down hanger rod|nos|Hydraulic hanging rod
Wardrobe mirror shutter|sqft|Mirror fixed shutter
Lacquer glass shutter|sqft|Back painted glass shutter
Wardrobe sensor light|nos|Motion sensor light
Jewellery locker drawer|nos|Lockable drawer with partitions
Window seat with storage|sqft|Seating ledge with storage below
Under staircase storage|sqft|Custom cabinets below stairs
Utility and broom cupboard|sqft|Tall utility storage
Open book shelf|sqft|Open shelving in approved finish
Overhead storage cabinet|sqft|Wall mounted closed storage
#Living and dining
Floating TV console|rft|Wall hung base unit
Marble finish TV wall|sqft|Marble look sheet or slab backdrop
Charcoal louver panel|sqft|Louver panels with adhesive and trims
WPC louver wall|sqft|WPC louvers on wall
PVC marble sheet cladding|sqft|Glossy marble look sheets
Veneer wall panelling with polish|sqft|Veneer on ply with polish
Wall moulding design|rft|Decorative mouldings with paint finish
Mirror wall cladding|sqft|Mirror with backing and edge finish
Bar counter unit|rft|Counter with storage and foot rest
Bar cabinet|nos|Display and bottle storage
Dining bench|nos|Bench with optional cushion
Dining chair supply|nos|Chair as per approved model
Centre table|nos|Custom coffee table
Side table|nos|Custom side table
Indoor swing with fixing|nos|Swing with ceiling hooks and chains
Wooden arch design|nos|Archway in approved finish
Pooja room bell and backlight panel|sqft|Backlit panel with design
#Bedroom and study
Single cot with storage|nos|Plywood cot with storage
Trundle bed|nos|Pull out second bed
Wall bed|nos|Foldable bed with mechanism
Bed back panelling|sqft|Wall panel behind bed
Fabric wall panel|sqft|Cushioned fabric panels
Wall mounted study table|nos|Foldable or fixed study ledge
Pin board|sqft|Fabric or cork board
Kids theme wall|sqft|Painted or printed theme design
Bay window cushion|sqft|Foam cushion with fabric
Mattress supply|nos|Mattress as per approved size
#Office and commercial
Director cabin table|nos|Premium table with side return
Visitor chair supply|nos|Chair as per approved model
Meeting room table|nos|Table with wire management
Training room table|nos|Foldable or modular table
Cafeteria table|nos|Table with laminate top
Cafeteria seating booth|rft|Upholstered booth seating
Reception back wall with logo|sqft|Panelling with logo provision
Waiting area sofa|nos|Seating as per approved design
Locker unit|nos|Lockable personal lockers
Trial room|nos|Cabin with door, mirror and hooks
Billing counter|rft|Counter with cable provision
Gondola display unit|nos|Two sided retail display
Wall slat panel display|sqft|Slat wall with accessories
Showcase with glass and light|sqft|Lockable display with lighting
Server rack enclosure|nos|Ventilated enclosure
Salon workstation with mirror|nos|Styling station
Clinic examination table|nos|Table with storage
#False ceiling
Peripheral false ceiling|sqft|Border ceiling with cove
POP false ceiling|sqft|POP ceiling on framework
Moisture resistant gypsum ceiling|sqft|MR board ceiling
Acoustic ceiling tile|sqft|Acoustic tiles on grid
Stretch ceiling|sqft|Stretch fabric ceiling with light
Metal baffle ceiling|sqft|Metal baffles with suspension
Ceiling access trap door|nos|Service access panel
Light and fan cut out|nos|Cutting and reinforcement
Ceiling POP cornice|rft|Cornice moulding
#Partitions and glass
Double glazed partition|sqft|Two layers of glass for sound control
Sliding glass door|sqft|Glass door with sliding track
Frosted film on glass|sqft|Frosted film cutting and fixing
Back painted glass cladding|sqft|Lacquered glass on wall
Fluted glass shutter or panel|sqft|Fluted glass in frame
Glass writing board|sqft|Toughened writing glass with studs
Acoustic partition insulation|sqft|Rockwool infill inside partition
Movable folding partition|sqft|Sliding folding panels with track
#Doors
Veneer door with polish|nos|Veneer finished shutter with hardware
Sliding wooden door|nos|Shutter with sliding track
Pocket sliding door|nos|Concealed sliding door
Louvered door|sqft|Ventilated shutter
Door frame in wood|rft|Frame with fixing
Architrave beading|rft|Door edge trim
Digital door lock|nos|Supply and fixing of smart lock
Door closer|nos|Supply and fixing
uPVC window|sqft|uPVC window with glass
Mesh sliding door|sqft|Insect screen door
#Electrical
Two way switch point|nos|Wiring for two way control
Modular switch plate replacement|nos|New plate and switches
UPS or inverter wiring|lot|Separate circuit for backup
Geyser point|nos|Power point with MCB
Doorbell point|nos|Wiring and switch
Video door phone installation|nos|Fixing and cabling
Chandelier installation|nos|Fixing with ceiling support
Track light with fittings|rft|Track and spot lights
Magnetic track light|rft|Magnetic track with modules
Profile light in wall or ceiling|rft|Aluminium profile with LED
Wall light fixing|nos|Point and fixture fixing
Ceiling fan installation|nos|Fixing of fan and regulator
Exhaust fan installation|nos|Fan fixing with cut out
Motion sensor|nos|Sensor supply and wiring
Smart home switch module|nos|App controlled switch module
Home theatre speaker cabling|lot|Concealed speaker cables
Earthing work|lot|Earthing connection and testing
#Plumbing and bathroom
Concealed cistern installation|nos|Frame, cistern and flush plate
Health faucet installation|nos|Faucet with angle valve
Overhead shower installation|nos|Concealed arm and diverter
Geyser installation|nos|Fixing with connections
Floor trap or linear drain|nos|Drain with grating
Washing machine inlet and outlet|nos|Water and drain points
Bathroom accessories fixing|lot|Towel rod, shelf and holders
Bathroom false ceiling|sqft|Moisture resistant ceiling
Bathroom niche|nos|Recessed shelf with tile finish
Bathtub installation|nos|Fixing and connections
#Painting and wall finishes
Repainting with one coat|sqft|Touch up and one coat
Ceiling paint|sqft|Primer and two coats
Stencil design on wall|sqft|Stencil artwork
Lime plaster finish|sqft|Decorative lime finish
Cement texture finish|sqft|Concrete look finish
Metallic paint finish|sqft|Metallic effect coats
Duco paint on wood|sqft|Primer, putty and duco coats
Melamine polish|sqft|Sanding and melamine coats
Anti-fungal damp treatment|sqft|Scraping, treatment and sealing
Custom wall mural|sqft|Printed or hand painted mural
Acoustic wall panel|sqft|Acoustic panels with fixing
#Flooring
Italian marble flooring|sqft|Laying, levelling and polishing
Granite flooring|sqft|Laying and polishing
Large format tile flooring|sqft|Laying with adhesive
Wooden deck flooring|sqft|WPC or timber deck on frame
SPC click flooring|sqft|SPC planks with underlay
Floor polishing|sqft|Grinding and polishing of existing floor
Epoxy tile grouting|sqft|Stain resistant grout
Staircase granite or wood treads|rft|Tread and riser finishing
#Furnishing and appliances
Sheer curtains|rft|Sheer fabric with track
Blackout curtains|rft|Blackout fabric with track
Roman blinds|sqft|Fabric blinds
Wooden venetian blinds|sqft|Blinds with fixing
Motorised curtain track|rft|Motor, track and remote
Sofa reupholstery|nos|Fabric and foam replacement
Cushions|nos|Cushions in selected fabric
Area rug|nos|Rug as per approved size
Wall art and frames|lot|Art selection and fixing
Indoor planters and plants|lot|Planters with plants
Vertical garden|sqft|Panel system with plants
Decor accessories styling|lot|Final styling before handover
#Balcony and outdoor
Balcony deck tiles|sqft|Interlocking deck tiles
Invisible safety grill|sqft|Steel cable grill
MS pergola|sqft|Fabrication, primer and paint
Balcony storage cabinet|sqft|Weather resistant storage
Cloth drying hanger|nos|Ceiling mounted hanger
Glass railing|rft|Toughened glass with fittings
SS handrail|rft|Stainless steel handrail
Polycarbonate roofing|sqft|Sheet on MS frame
#Air conditioning and safety
AC copper piping|rft|Insulated copper pipe and drain
Split AC installation|nos|Indoor and outdoor unit fixing
AC ducting and grille|rft|Duct with grille
Fresh air or exhaust ducting|rft|Duct and louvres
Smoke detector|nos|Supply and fixing
Fire extinguisher|nos|Supply with wall bracket
CCTV camera supply and fixing|nos|Camera with configuration
Biometric access control|nos|Device, lock and wiring`;

export const PACKS={"Modular kitchen":["Kitchen base units","Kitchen wall units","Kitchen loft units","Tandem drawer","Cutlery tray drawer","Bottle pull out","Granite counter with edge polish","Kitchen backsplash tile or glass"],"Bedroom":["Queen size cot with storage","Sliding wardrobe","Wardrobe loft","Bedside table","Study table with shelves","Curtains with track"],"Living room":["TV unit with back panel","Gypsum board false ceiling","LED panel or downlight fixing","Interior emulsion paint","Foyer console unit"],"Office fit-out":["Reception table","Workstation with partition screen","Manager cabin table","Toughened glass partition 12mm","Grid ceiling 2x2","Light point wiring","LAN or data point","Vinyl wall graphics"],"Bathroom":["Waterproofing treatment","Floor tile laying","Wall tile laying","WC installation","Wash basin installation","CP fittings installation","Vanity unit","Bathroom WPC door"]};

export const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const findKey = (t) => Object.keys(db.lib).find((k) => norm(k) == norm(t) || norm(db.lib[k].t) == norm(t));
export const keys = () => Object.keys(db.lib).filter((k) => !db.lib[k].x);
export const categories = () => [...new Set(keys().map((k) => db.lib[k].c))];

export function addToLib(x) {
  const lib = db.lib, t = String(x.t || "").trim();
  if (!t) return null;
  let k = findKey(t);
  if (!k) { k = t.slice(0, 60); while (lib[k]) k += " 2"; lib[k] = { t, d: x.d || "", u: UNITS.includes(x.u) ? x.u : "nos", r: 0, c: x.c || "My items" }; }
  const e = lib[k];
  if (+x.r > 0) e.r = +x.r;
  if (x.d && !e.d) e.d = x.d;
  delete e.x;
  return k;
}

/** Adds every item used in quotations to the library and counts how often each was used. */
export function learn(current) {
  const count = {}, lib = db.lib, all = db.jobs.map((j) => j.q).filter(Boolean);
  if (current) all.push(current);
  all.forEach((q, n) => {
    for (const s of q.sections || []) for (const x of s.items) {
      if (!x.title) continue;
      const old = findKey(x.title);
      if (old && lib[old].x) continue;
      const k = addToLib({ t: x.title, d: x.desc, u: x.unit, r: old && lib[old].r ? 0 : x.rate });
      if (n < db.jobs.length) count[k] = (count[k] || 0) + 1;
    }
  });
  return count;
}

export function seedLib() {
  const lib = db.lib;
  let c = "";
  for (const l of CAT.split("\n")) {
    if (!l) continue;
    if (l[0] == "#") { c = l.slice(1); continue; }
    const [n, u, d] = l.split("|");
    if (!lib[n]) lib[n] = { t: n, d: d.split(";").join("\n"), u, r: 0, c };
  }
  const own = { "False ceiling alteration": "False ceiling", "Wooden partition": "Partitions and glass", "Partition door": "Doors", "Laminate replacement": "Painting and wall finishes", "Power point (8 module)": "Electrical", "Window film": "Signage and branding", "Logo sticker": "Signage and branding" };
  for (const k in lib) if (!lib[k].c) lib[k].c = own[k] || "My items";
}
