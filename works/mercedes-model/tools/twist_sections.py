"""Measured section contours, PDF p85 (native lower image 655 x 776).

The Schott is NOT the whole Twist. Coordinates and dimension strings are
kept separate from raster readings. p86 is developed formwork, not another
vertical section; it supplies no additional unambiguous elevation stations.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

# Pixel readings along visible concrete outlines. Rebar and dashed construction
# lines are excluded. Printed heights calibrate vertical scale independently.
FRONT_TOP = [(170,78),(318,78),(324,98),(336,125),(351,150),(371,173),(397,194),(427,214),(463,231),(500,245),(539,254)]
FRONT_BOTTOM = [(170,147),(190,172),(216,199),(247,222),(282,244),(323,263),(367,281),(418,298),(539,298)]
BACK_TOP = [(166,477),(309,477),(318,507),(333,540),(352,567),(378,592),(409,612),(448,629),(489,644),(529,655)]
BACK_BOTTOM = [(166,550),(187,575),(214,600),(244,623),(281,645),(321,663),(367,681),(449,696),(529,696)]

def section(top, bottom, x0, x1, length, ytop, ybottom):
    u=np.linspace(0,1,241)
    sy=(27.63-20.51)/(ybottom-ytop)
    def curve(points):
        p=np.array(points,float)
        return 27.63-(PchipInterpolator((p[:,0]-x0)/(x1-x0),p[:,1])(u)-ytop)*sy
    ztop,zbottom=curve(top),curve(bottom)
    assert np.all(ztop>zbottom)
    return dict(length=length, stations=np.round(u*length,5).tolist(),
                top=np.round(ztop,5).tolist(),bottom=np.round(zbottom,5).tolist())

def build():
    return dict(source_pages=[85,86], type='Schott b=100cm; not a full Twist shell',
      placement_status='reference component only; global drawing registration not verified',
      reading_tolerance_m=0.10,
      front_origin=[14.3801,-9.5252,27.63],back_origin=[15.3647,-9.2727,27.63],
      front=section(FRONT_TOP,FRONT_BOTTOM,170,539,11.94,78,298),
      back=section(BACK_TOP,BACK_BOTTOM,166,529,11.799,477,696),
      reference_only=True)
